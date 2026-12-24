/* CSS projects: css = all <style> text, has(sel) = a rule with this exact selector exists,
   prop(sel, name) = last value written for that property in rules with this selector (or null) */
export function cssTools(doc) {
  const css = [...doc.querySelectorAll("style")]
    .map((n) => n.textContent)
    .join("\n");
  const clean = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const rules = [];
  const re = /([^{}]+)\{([^{}]*)\}/g;
  let m;
  while ((m = re.exec(clean))) {
    const selectors = m[1]
      .split(",")
      .map((x) => x.trim().replace(/\s+/g, " "))
      .filter((x) => x && (!x.startsWith("@") || x === "@font-face"));
    if (selectors.length) rules.push({ selectors, body: m[2] });
  }
  const norm = (x) => String(x).trim().replace(/\s+/g, " ");
  const has = (sel) => rules.some((r) => r.selectors.includes(norm(sel)));
  const prop = (sel, name) => {
    let value = null;
    rules.forEach((r) => {
      if (!r.selectors.includes(norm(sel))) return;
      r.body.split(";").forEach((d) => {
        const i = d.indexOf(":");
        if (
          i > 0 &&
          d.slice(0, i).trim().toLowerCase() === name.toLowerCase()
        ) {
          value = d
            .slice(i + 1)
            .replace(/!important/i, "")
            .trim();
        }
      });
    });
    return value;
  };
  return { css, prop, has };
}
