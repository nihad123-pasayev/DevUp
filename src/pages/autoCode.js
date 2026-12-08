// autoCode: finds code inside plain note text and wraps it in ``` fences with a language,
// so the Notes markdown view shows it as a coloured code block.
// Text that already has ``` fences is left as it is.

const CODE_START =
  /^\s*(const|let|var|function|async|await|return|import|export|class|interface|type|enum|if|else|for|while|switch|case|try|catch|throw|new|console\.|document\.|window\.|module\.|require\(|def |elif |print\(|from \w+ import|lambda |except\b|with \w|SELECT\b|INSERT\b|UPDATE\b|DELETE\b|CREATE\b|ALTER\b|DROP\b|FROM\b|WHERE\b|GROUP BY\b|ORDER BY\b|JOIN\b|VALUES\b|@\w+|#include|package |public |private |void |final |\$ |> |npm |npx |yarn |pnpm |git |cd |ls\b|mkdir |rm |cp |mv |sudo |apt |pip |python3? |node |docker |kubectl |curl |chmod |chown |cat |echo |grep |flutter |dart |<!DOCTYPE|<\/?[a-zA-Z][\w-]*(\s[^>]*)?\/?>)/;

const CODE_END = /([;{}()[\]]|=>|\):|,\s*$|\/>|<\/[\w-]+>)\s*$/;
const CODE_INSIDE = /(=>|===|!==|\+=|-=|&&|\|\||\w+\([^)]*\)|\w+\.\w+\(|=\s*["'`[{\d]|<\/?[a-zA-Z][\w-]*[\s>]|[\w-]+\s*:\s*[^:]+;|\bfunction\b|\breturn\b)/;

function isProse(line) {
  const t = line.trim();
  const words = t.split(/\s+/).length;
  // a normal sentence: starts with a letter, many words, ends with . ! ? and has no code symbols
  return /^[A-Za-zÀ-ž"'(]/.test(t) && words >= 6 && /[.!?]$/.test(t) && !/[;{}=<>]|=>/.test(t);
}

function isCodeLine(line) {
  const t = line.trim();
  if (!t) return false;
  if (isProse(t)) return false;
  if (CODE_START.test(t)) return true;
  if (CODE_END.test(t) && /[^\w\s]/.test(t)) return true;
  if (CODE_INSIDE.test(t) && t.split(/\s+/).length <= 12) return true;
  if (/^\s{2,}\S/.test(line) || /^\t/.test(line)) return "indent"; // only counts inside a block
  if (/^[}\])]+[;,)]*$/.test(t)) return true;
  return false;
}

function detectLang(code) {
  if (/<!DOCTYPE|<\/?(html|head|body|div|span|p|a|img|ul|li|section|header|footer|main|form|input|button|h[1-6]|script|style|link|meta)\b/i.test(code)) return "html";
  if (/^\s*(SELECT|INSERT|UPDATE|DELETE|CREATE|ALTER|DROP|WITH)\b/im.test(code)) return "sql";
  if (/^\s*(def |elif |print\(|from \w+ import|import \w+\s*$)/m.test(code) || /:\s*$/m.test(code) && !/[{};]/.test(code)) return "python";
  if (/^\s*(\$ |npm |npx |yarn |pnpm |git |cd |ls\b|mkdir |rm |cp |mv |sudo |apt |pip |docker |kubectl |curl |chmod |chown |cat |echo |grep |flutter )/m.test(code)) return "bash";
  if (/^\s*(void main|import 'package:|Widget |@override|final \w+ = )/m.test(code)) return "dart";
  if (/^[\s.#:\w-[\]="'>~+*,]+\{[^}]*\}?/m.test(code) && /[\w-]+\s*:\s*[^;{}]+;/.test(code) && !/\b(const|let|var|function|return)\b/.test(code)) return "css";
  if (/:\s*(string|number|boolean|any|void)\b|\binterface\s+\w+|\btype\s+\w+\s*=/.test(code)) return "ts";
  return "js";
}

export function autoFenceCode(text) {
  if (!text || /```/.test(text)) return text;
  const lines = text.split("\n");
  const out = [];
  let block = [];

  const flush = () => {
    const trailing = [];
    while (block.length && !block[block.length - 1].trim()) trailing.unshift(block.pop());
    const real = block.filter((l) => l.trim());
    if (real.length) {
      const code = block.join("\n");
      out.push("```" + detectLang(code), code, "```");
    }
    out.push(...trailing);
    block = [];
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const kind = isCodeLine(line);
    if (kind === true || (kind === "indent" && block.length)) {
      block.push(line);
    } else if (!line.trim() && block.length) {
      // blank line: keep it inside the block only if code continues after it
      const next = lines.slice(i + 1).find((l) => l.trim());
      if (next && isCodeLine(next) === true) block.push(line);
      else { flush(); out.push(line); }
    } else {
      if (block.length) flush();
      out.push(line);
    }
  }
  if (block.length) flush();
  return out.join("\n");
}
