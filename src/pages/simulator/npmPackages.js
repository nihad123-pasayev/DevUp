// Real "npm install": packages come from esm.sh. The list is remembered in this browser.
const KEY = "devup-sim-npm";
const SPEC = /^((?:@[a-z0-9~-][\w.-]*\/)?[a-z0-9~-][\w.-]*)(@[\w.^~-]+)?$/i;

export function installedPackages() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) || {};
  } catch {
    return {};
  }
}

// "lodash/get" -> ["lodash", "/get"]
export function splitName(name) {
  const parts = name.split("/");
  const n = name.startsWith("@") ? 2 : 1;
  return [parts.slice(0, n).join("/"), parts.slice(n).map((p) => `/${p}`).join("")];
}

export const packageUrl = (name, version) => {
  const [pkg, sub] = splitName(name);
  return `https://esm.sh/${pkg}${version}${sub}?bundle&target=es2022`;
};

export async function installPackage(spec) {
  const match = SPEC.exec(spec);
  if (!match) return `${spec}: this is not a package name`;
  const [, name, version = ""] = match;
  try {
    const res = await fetch(packageUrl(name, version));
    if (!res.ok) return `npm error 404: ${spec} was not found`;
  } catch {
    return `npm error: could not download ${spec}. Check your connection.`;
  }
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...installedPackages(), [name]: version }));
  } catch {
    return "npm error: the browser storage is blocked";
  }
  return `added ${name}${version}. Use: const x = require("${name}")`;
}
