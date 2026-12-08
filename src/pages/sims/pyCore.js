// Python sim core: runs the learner's code in Pyodide and evaluates the step checks.
// pyRun must stay self-contained (no outer references): it is also copied into a Web Worker.
export const PY_CDN = "https://cdn.jsdelivr.net/pyodide/v0.26.4/full/";

export async function pyRun(pyodide, p) {
  const out = [];
  pyodide.setStdout({ batched: (s) => out.push(s) });
  pyodide.setStderr({ batched: (s) => out.push(s) });
  const FS = pyodide.FS;
  const mk = (d) => {
    try {
      FS.mkdir(d);
    } catch {
      /* exists */
    }
  };
  const wipe = (d) => {
    for (const n of FS.readdir(d)) {
      if (n === "." || n === "..") continue;
      const f = d + "/" + n;
      if (FS.isDir(FS.stat(f).mode)) {
        wipe(f);
        try {
          FS.rmdir(f);
        } catch {
          /* ignore */
        }
      } else {
        try {
          FS.unlink(f);
        } catch {
          /* ignore */
        }
      }
    }
  };
    const setup = () => {
    mk("/work");
    wipe("/work");
    for (const [name, content] of Object.entries(p.files || {})) {
      const parts = name.replace(/^\/?(work\/)?/, "").split("/");
      let d = "/work";
      for (let i = 0; i < parts.length - 1; i++) {
        d += "/" + parts[i];
        mk(d);
      }
      FS.writeFile(d + "/" + parts[parts.length - 1], content);
    }
    pyodide.runPython("import os, sys, warnings\nos.chdir('/work')\nif '/work' not in sys.path:\n    sys.path.insert(0, '/work')\nfor _m in [m for m in sys.modules if getattr(sys.modules[m], '__file__', None) and str(sys.modules[m].__file__).startswith('/work/')]:\n    del sys.modules[_m]\nos.environ['MPLBACKEND'] = 'Agg'\nwarnings.filterwarnings('ignore', message='.*non-GUI backend.*')\nif 'matplotlib.pyplot' in sys.modules:\n    sys.modules['matplotlib.pyplot'].close('all')");
  };
  let loadErr = "";
  const short = (e) => String((e && e.message) || e).trim().split("\n").pop();
  const srcs = [p.code].concat(
    Object.entries(p.files || {})
      .filter(([n]) => n.endsWith(".py"))
      .map(([, c]) => c)
  );
  // Module names from any text, also code kept inside strings ("...\nimport numpy as np").
  const textMods = new Set();
  const re = /(?:^|\\n|[\n;"'`])[ \t]*(?:from[ \t]+([A-Za-z_]\w*)|import[ \t]+([A-Za-z_][\w \t,.]*))/g;
  for (const s of srcs) {
    for (const m of String(s || "").matchAll(re)) {
      if (m[1]) textMods.add(m[1]);
      else m[2].split(",").forEach((part) => {
        const n = part.trim().split(/[.\s]/)[0];
        if (n) textMods.add(n);
      });
    }
  }
  const notFound = (mods) => {
    pyodide.globals.set("__mods", JSON.stringify([...mods]));
    return JSON.parse(pyodide.runPython("import importlib.util, json\n_r = []\nfor _m in json.loads(__mods):\n    try:\n        if importlib.util.find_spec(_m) is None:\n            _r.append(_m)\n    except Exception:\n        _r.append(_m)\njson.dumps(_r)"));
  };
  // Pyodide packages first (numpy, pandas, sklearn, ...); PyPI (micropip) only for real imports.
  const ensure = async (mods, pypi) => {
    if (!mods.size) return;
    try {
      await pyodide.loadPackagesFromImports([...mods].map((m) => "import " + m).join("\n"));
    } catch (e) {
      loadErr = "Could not load a package: " + short(e);
    }
    let left = [];
    try {
      left = notFound(mods).filter((m) => pypi.has(m));
    } catch {
      /* scan failed: the run still shows the normal error */
    }
    if (!left.length) return;
    try {
      await pyodide.loadPackage("micropip");
      const micropip = pyodide.pyimport("micropip");
      for (const m of left) {
        try {
          await micropip.install(m);
        } catch (e) {
          loadErr = "Could not install " + m + ": " + short(e);
        }
      }
      micropip.destroy();
    } catch (e) {
      loadErr = "Could not load micropip: " + short(e);
    }
  };
  const astMods = new Set();
  try {
    pyodide.globals.set("__srcs", JSON.stringify(srcs.map((s) => String(s || ""))));
    JSON.parse(pyodide.runPython("import json\nfrom pyodide.code import find_imports\n_s = set()\nfor _c in json.loads(__srcs):\n    try:\n        _s.update(find_imports(_c))\n    except Exception:\n        pass\njson.dumps(sorted(_s))")).forEach((m) => astMods.add(m));
  } catch {
    /* scan failed */
  }
  await ensure(new Set([...textMods, ...astMods]), astMods);

  let g = null;
  let error = null;
  const tried = new Set();
  // If a module is still missing (dynamic import, unusual wrapper), load it and run once more.
  for (let attempt = 0; attempt < 4; attempt++) {
    out.length = 0;
    setup();
    if (g) g.destroy();
    g = pyodide.globals.get("dict")();
    error = null;
    try {
      await pyodide.runPythonAsync(p.code, { globals: g });
    } catch (e) {
      error = String((e && e.message) || e).trim().split("\n").slice(-6).join("\n");
    }
    const miss = error && /No module named '([\w.]+)'/.exec(error);
    if (!miss) break;
    const top = miss[1].split(".")[0];
    if (tried.has(top)) break;
    tried.add(top);
    await ensure(new Set([top]), new Set([top]));
    let still = [top];
    try {
      still = notFound([top]);
    } catch {
      /* keep the error */
    }
    if (still.length) break;
  }
  if (error && loadErr && /ModuleNotFoundError|No module named/.test(error)) error = loadErr + "\n" + error;
  let images = [];
  try {
    images = JSON.parse(
      pyodide.runPython(
        "import sys, io, base64, json\n_imgs = []\nif 'matplotlib.pyplot' in sys.modules:\n    _plt = sys.modules['matplotlib.pyplot']\n    for _n in _plt.get_fignums():\n        _b = io.BytesIO()\n        _plt.figure(_n).savefig(_b, format='png', dpi=100, bbox_inches='tight')\n        _imgs.append(base64.b64encode(_b.getvalue()).decode())\njson.dumps(_imgs)"
      )
    );
  } catch {
    /* no figures to show */
  }
  const stdout = out.join("\n");
  const failed = [];
  if (!error) {
    for (const c of p.checks || []) {
      try {
        if (c.type === "out") {
          if (!new RegExp(c.test, c.flags || "i").test(stdout)) failed.push(c.fail);
        } else if (c.type === "code") {
          if (!new RegExp(c.test, c.flags || "").test(p.code)) failed.push(c.fail);
        } else if (c.type === "file") {
          let txt = "";
          try {
            txt = FS.readFile("/work/" + c.path, { encoding: "utf8" });
          } catch {
            txt = null;
          }
          if (txt === null) failed.push(c.fail);
          else if (c.test && !new RegExp(c.test, c.flags || "i").test(txt)) failed.push(c.fail);
        } else if (c.type === "eval") {
          g.set("__pre", c.pre || "");
          g.set("__expr", c.expr);
          const val = pyodide.runPython("exec(__pre)\nrepr(eval(__expr))", { globals: g });
          const ok = c.expectRe ? new RegExp(c.expectRe).test(val) : val === c.expect;
          if (!ok) failed.push(c.fail);
        }
      } catch (e) {
        failed.push(c.fail + " (your code raised an error in this test: " + String((e && e.message) || e).trim().split("\n").pop() + ")");
      }
    }
  }
  return { stdout, error, failed, images };
}