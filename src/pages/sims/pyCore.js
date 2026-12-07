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
  pyodide.runPython("import os, sys\nos.chdir('/work')\nif '/work' not in sys.path:\n    sys.path.insert(0, '/work')\nfor _m in [m for m in sys.modules if getattr(sys.modules[m], '__file__', None) and str(sys.modules[m].__file__).startswith('/work/')]:\n    del sys.modules[_m]");
  let loadErr = "";
  const srcAll = p.code + "\n" + Object.values(p.files || {}).join("\n");
  const need = ["numpy", "pandas", "matplotlib"].filter((n) => new RegExp("\\b" + n + "\\b").test(srcAll));
  if (/\bpandas\b/.test(srcAll) && !need.includes("numpy")) need.push("numpy");
  if (need.length) {
    try {
      await pyodide.loadPackage(need);
    } catch (e) {
      loadErr = "Could not load " + need.join(", ") + ": " + String((e && e.message) || e).trim().split("\n").pop();
    }
  }
  pyodide.runPython("import os, sys\nos.environ['MPLBACKEND'] = 'Agg'\nif 'matplotlib.pyplot' in sys.modules:\n    sys.modules['matplotlib.pyplot'].close('all')");
  const g = pyodide.globals.get("dict")();
  let error = null;
  try {
    await pyodide.runPythonAsync(p.code, { globals: g });
  } catch (e) {
    error = String((e && e.message) || e).trim().split("\n").slice(-6).join("\n");
    if (loadErr && /ModuleNotFoundError|No module named/.test(error)) error = loadErr + "\n" + error;
  }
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