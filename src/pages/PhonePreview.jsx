import { Component, createElement, useEffect, useMemo, useRef, useState } from "react";
import * as React from "react";
import * as JsxRuntime from "react/jsx-runtime";
import * as RNWeb from "react-native-web";
import { transform } from "sucrase";
import "./PhonePreview.css";

// Compiles the lesson's TypeScript/JSX and runs it with react-native-web, right in the page.
function compile(code) {
  const out = transform(code, {
    transforms: ["typescript", "jsx", "imports"],
    jsxRuntime: "automatic",
    production: true,
  }).code;
  const mod = { exports: {} };
  const req = (name) => {
    if (name === "react") return React;
    if (name === "react-native") return RNWeb;
    if (name === "react/jsx-runtime") return JsxRuntime;
    throw new Error("This preview cannot load the module: " + name);
  };
  new Function("require", "module", "exports", out)(req, mod, mod.exports);
  const e = mod.exports;
  return e.default || e;
}

// Several files: resolves "./x" and "../x" imports between the learner's files.
function compileFiles(files, entry) {
  const cache = {};
  const resolve = (from, spec) => {
    const parts = from.split("/").slice(0, -1);
    for (const seg of spec.split("/")) {
      if (seg === ".") continue;
      if (seg === "..") parts.pop();
      else parts.push(seg);
    }
    return parts.join("/") || "/";
  };
  const find = (p) => {
    for (const ext of ["", ".tsx", ".ts", ".jsx", ".js", "/index.tsx", "/index.ts"]) {
      if (files[p + ext] !== undefined) return p + ext;
    }
    return null;
  };
  function load(path) {
    if (cache[path]) return cache[path].exports;
    const out = transform(files[path], {
      transforms: ["typescript", "jsx", "imports"],
      jsxRuntime: "automatic",
      production: true,
    }).code;
    const mod = { exports: {} };
    cache[path] = mod;
    const req = (name) => {
      if (name === "react") return React;
      if (name === "react-native") return RNWeb;
      if (name === "react/jsx-runtime") return JsxRuntime;
      if (name.startsWith(".")) {
        const full = find(resolve(path, name));
        if (!full) throw new Error('Cannot find "' + name + '" imported from ' + path);
        return load(full);
      }
      throw new Error("This preview cannot load the module: " + name);
    };
    new Function("require", "module", "exports", out)(req, mod, mod.exports);
    return mod.exports;
  }
  const first = find(entry);
  if (!first) throw new Error("Missing " + entry);
  const e = load(first);
  return e.default || e;
}

class Boundary extends Component {
  constructor(props) {
    super(props);
    this.state = { err: "" };
  }
  static getDerivedStateFromError(e) {
    return { err: String(e && e.message ? e.message : e) };
  }
  render() {
    if (this.state.err) return <pre className="pv-err">{this.state.err}</pre>;
    return this.props.children;
  }
}

function SnackPhone({ code, files }) {
  const source = files ? JSON.stringify(files) : code;
  const [shown, setShown] = useState(source);

  useEffect(() => {
    const t = setTimeout(() => setShown(source), 500);
    return () => clearTimeout(t);
  }, [source]);

  const result = useMemo(() => {
    try {
      return { App: files ? compileFiles(JSON.parse(shown), "/App.tsx") : compile(shown) };
    } catch (e) {
      return { error: String(e && e.message ? e.message : e) };
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown]);

  return (
    <div className="pv-wrap">
      <div className="pv-phone">
        <div className="pv-sp">
          <div className="pv-root">
            {result.error ? (
              <pre className="pv-err">{result.error}</pre>
            ) : (
              <Boundary key={shown}>{createElement(result.App)}</Boundary>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function DartPadFrame({ code }) {
  const frameRef = useRef(null);
  const codeRef = useRef(code);
  const readyRef = useRef(false);
  const [round, setRound] = useState(0);

  function send() {
    const w = frameRef.current && frameRef.current.contentWindow;
    if (!w) return;
    w.postMessage({ type: "sourceCode", sourceCode: codeRef.current }, "*");
  }

  // Every time the learner edits the code, push it into the frame.
  useEffect(() => {
    codeRef.current = code;
    if (!readyRef.current) return undefined;
    const t = setTimeout(send, 400);
    return () => clearTimeout(t);
  }, [code]);

  useEffect(() => {
    readyRef.current = false;
    function onMessage(event) {
      const w = frameRef.current && frameRef.current.contentWindow;
      if (!w || event.source !== w) return;
      if (event.data && event.data.type === "ready") {
        readyRef.current = true;
        send();
      }
    }
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [round]);

  return (
    <div className="pv-wrap">
      <div className="pv-dart-bar">
        <span>Flutter preview</span>
        <button type="button" onClick={() => setRound((n) => n + 1)}>
          Reload preview
        </button>
      </div>
      <iframe
        key={round}
        ref={frameRef}
        className="pv-dart"
        title="Flutter preview"
        src="https://dartpad.dev/?embed=true&theme=light"
      />
      <p className="pv-note">
        Your code is sent to the preview automatically when you type. Finish
        the TODO steps, then press Run inside the frame.
      </p>
    </div>
  );
}

export default function PhonePreview({ kind, code, files }) {
  if (kind === "snack") return <SnackPhone code={code} files={files} />;
  if (kind === "dartpad") return <DartPadFrame code={code} />;
  return null;
}