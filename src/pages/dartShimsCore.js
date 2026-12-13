// DartPad has no pub packages beyond its own list. For the preview only, we drop the
// import of a missing package and add a small stand-in with the same names to the end
// of the file. The learner's code, the lesson text and the labs stay as they are.

const SHIMS = {
  "go_router/go_router.dart": { shim: "go_router", imports: ["dart:async"] },
  "provider/provider.dart": { shim: "provider", imports: [] },
  "flutter_bloc/flutter_bloc.dart": { shim: "flutter_bloc", imports: ["dart:async"] },
  "flutter_riverpod/flutter_riverpod.dart": {
    shim: "flutter_riverpod",
    imports: ["dart:async", "package:flutter/scheduler.dart"],
  },
  "http/http.dart": { shim: "http", imports: [] },
  "http/testing.dart": { shim: "http_testing", imports: [], needs: ["http"] },
  "google_fonts/google_fonts.dart": { shim: "google_fonts", imports: [] },
};

const IMPORT = /^[ \t]*import\s+['"]package:([^'"]+)['"]([^;]*);/gm;

export function addShims(code, sources) {
  const used = [];
  const prefixes = [];
  let out = String(code).replace(IMPORT, (line, path, rest) => {
    const entry = SHIMS[path];
    if (!entry) return line;
    for (const name of [...(entry.needs || []), entry.shim]) {
      if (!used.includes(name)) used.push(name);
    }
    const prefix = rest.match(/\bas\s+(\w+)/);
    if (prefix) prefixes.push({ prefix: prefix[1], shim: entry.shim });
    // One line in, one line out, so error line numbers still match the editor.
    return entry.imports.map((i) => `import '${i}';`).join(" ");
  });
  if (!used.length) return code;

  for (const { prefix, shim } of prefixes) {
    if (shim === "http") {
      // http.get(url) -> httpGet(url), http.Response -> Response
      out = out.replace(
        new RegExp(`\\b${prefix}\\.(get|post|put|patch|delete)\\b`, "g"),
        (m, fn) => "http" + fn[0].toUpperCase() + fn.slice(1),
      );
    }
    out = out.replace(new RegExp(`\\b${prefix}\\.(?=[A-Z])`, "g"), "");
  }

  return [out.trimEnd(), ...used.map((name) => sources[name])].join("\n\n") + "\n";
}
