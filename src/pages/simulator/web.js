// HTML/CSS/JS tasks: the project becomes one page in a sandboxed frame.
// The same rules are used by scripts/challenges/web_page.py on the server.
const CSP = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline' 'unsafe-eval'; img-src data:">`;

export function buildPage(files) {
  const local = (name) => files[name.replace(/^\.\//, "")];
  const html = (files["index.html"] || "")
    .replace(/<link\b[^>]*?href=["']([^"']+\.css)["'][^>]*>/gi, (_, n) => (local(n) !== undefined ? `<style>${local(n)}</style>` : ""))
    .replace(/<script\b[^>]*?src=["']([^"']+\.js)["'][^>]*>\s*<\/script>/gi, (_, n) =>
      local(n) !== undefined ? `<script>${local(n).replace(/<\/script/g, "<\\/script")}</script>` : "",
    );
  return CSP + html;
}

export function runWeb(files, checks) {
  const mark = `sim-${Math.random().toString(36).slice(2)}`;
  const tests = JSON.stringify(checks.map((c) => c.test)).replace(/</g, "\\u003c");
  const head = `<script>const __log=[];for(const k of ["log","warn","error"])console[k]=(...a)=>__log.push(a.join(" "));addEventListener("error",(e)=>__log.push(e.message));</script>`;
  const probe = `<script>addEventListener("load",()=>setTimeout(()=>{const r=${tests}.map((t)=>{try{return !!(0,eval)(t)}catch{return false}});parent.postMessage({mark:"${mark}",r,log:__log},"*")},60));</script>`;

  return new Promise((resolve) => {
    const frame = document.createElement("iframe");
    frame.setAttribute("sandbox", "allow-scripts");
    // same size as the server check
    frame.style.cssText = "position:fixed;left:-10000px;top:0;width:1000px;height:700px";
    const done = (result) => {
      clearTimeout(timer);
      window.removeEventListener("message", listen);
      frame.remove();
      resolve({ images: [], ...result });
    };
    const listen = (e) => {
      if (e.source !== frame.contentWindow || e.data?.mark !== mark) return;
      done({ output: e.data.log.join("\n"), error: "", failed: checks.filter((_, i) => !e.data.r[i]).map((c) => c.fail) });
    };
    const timer = setTimeout(() => done({ output: "", error: "The page did not finish loading.", failed: [] }), 6000);
    window.addEventListener("message", listen);
    frame.srcdoc = buildPage(files).replace(CSP, CSP + head) + probe;
    document.body.appendChild(frame);
  });
}
