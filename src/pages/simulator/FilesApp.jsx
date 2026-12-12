import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "../../supabaseclient";
import { companyDocs } from "./companyDocs";
import { folderName, readProject, readmeOf } from "./project";

const PLACES = [["Desktop/", "Desktop"], ["Documents/", "Documents"], ["Downloads/", "Downloads"], ["Projects/", "Projects"], ["trash", "Recycle Bin"]];
const writable = (p) => /^(Desktop|Documents|Downloads)\//.test(p) && !p.startsWith("Documents/Company/");

function Notepad({ path, content, readOnly, onSave, onClose, onDownload }) {
  const [text, setText] = useState(content);
  const [saved, setSaved] = useState(true);
  const save = async () => {
    if (await onSave(path, text)) setSaved(true);
  };
  return (
    <div
      className="xpl-note"
      onKeyDown={(e) => {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
          e.preventDefault();
          if (!readOnly) save();
        }
      }}
    >
      <div className="xpl-bar">
        <button type="button" onClick={() => (saved || window.confirm("Close without saving?")) && onClose()}>&#8592; Back</button>
        <b>{path}{saved ? "" : " *"}</b>
        {readOnly ? <small>Read only</small> : <button type="button" onClick={save}>Save</button>}
        <button type="button" onClick={() => onDownload(path, text)}>Download</button>
      </div>
      <textarea value={text} readOnly={readOnly} spellCheck="false" aria-label={path} maxLength={100000} onChange={(e) => { setText(e.target.value); setSaved(false); }} />
    </div>
  );
}

export default function FilesApp({ box, company, field, onOpenTask }) {
  const [own, setOwn] = useState([]);
  const [dir, setDir] = useState("Documents/");
  const [openPath, setOpenPath] = useState(null);
  const [naming, setNaming] = useState(null);
  const [error, setError] = useState("");

  const load = useCallback(
    () => supabase.rpc("sim_fs_list").then(({ data, error: e }) => (e ? setError("Could not read the disk.") : setOwn(data || []))),
    [],
  );
  useEffect(() => {
    load();
  }, [load]);

  const call = async (fn, args) => {
    setError("");
    const { error: e } = await supabase.rpc(fn, args);
    if (e) setError(e.message);
    await load();
    return !e;
  };

  // every readable file: own files, company documents and the task projects
  const files = useMemo(() => {
    const all = {};
    for (const [path, content] of Object.entries(companyDocs(company, field))) all[path] = { content, readOnly: true };
    for (const m of (box.mails || []).filter((x) => x.task)) {
      const root = `Projects/${folderName(m.task.title)}/`;
      for (const [name, content] of Object.entries({ ...readProject(m), "README.md": readmeOf(m) })) all[root + name] = { content, readOnly: true, task: m.id };
    }
    for (const f of own) if (!f.trashed) all[f.path] = { content: f.content, readOnly: false, at: f.at };
    return all;
  }, [own, box.mails, company, field]);

  const trashed = own.filter((f) => f.trashed);
  const rows = useMemo(() => {
    const folders = new Set();
    const list = [];
    for (const path of Object.keys(files)) {
      if (!path.startsWith(dir)) continue;
      const rest = path.slice(dir.length);
      if (!rest) continue;
      if (rest.includes("/")) folders.add(rest.slice(0, rest.indexOf("/") + 1));
      else list.push({ path, name: rest });
    }
    return [...[...folders].sort().map((name) => ({ path: dir + name, name, folder: true })), ...list];
  }, [files, dir]);

  const download = (path, content) => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([content], { type: "text/plain" }));
    a.download = path.split("/").pop();
    a.click();
    URL.revokeObjectURL(a.href);
  };
  const create = async (e) => {
    e.preventDefault();
    const name = naming.name.trim();
    if (!name || /[\\/]/.test(name)) return setError("Write a name without slashes.");
    const path = naming.folder ? `${dir}${name}/` : `${dir}${name.includes(".") ? name : `${name}.txt`}`;
    if (await call("sim_fs_save", { p_path: path, p_content: "", p_new: true })) {
      setNaming(null);
      if (!naming.folder) setOpenPath(path);
    }
  };
  const upload = async (e) => {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file) return;
    if (file.size > 100000) return setError("The file is too big (100 KB at most).");
    const content = await file.text();
    if (content.includes("\u0000")) return setError("Only text files can be opened here.");
    call("sim_fs_save", { p_path: dir + file.name, p_content: content, p_new: true });
  };

  if (openPath && files[openPath]) {
    const f = files[openPath];
    return (
      <Notepad
        key={openPath}
        path={openPath}
        content={f.content}
        readOnly={f.readOnly}
        onClose={() => setOpenPath(null)}
        onDownload={download}
        onSave={(p, c) => call("sim_fs_save", { p_path: p, p_content: c })}
      />
    );
  }

  const parts = dir.split("/").filter(Boolean);
  return (
    <div className="xpl">
      <div className="xpl-side">
        {PLACES.map(([id, label]) => (
          <button type="button" key={id} className={dir.startsWith(id) ? "is-on" : ""} onClick={() => { setDir(id); setNaming(null); setError(""); }}>
            {label}
            {id === "trash" && trashed.length > 0 && <span>{trashed.length}</span>}
          </button>
        ))}
      </div>
      <div className="xpl-main">
        <div className="xpl-bar">
          {dir !== "trash" && parts.length > 1 && <button type="button" aria-label="Up" onClick={() => setDir(`${parts.slice(0, -1).join("/")}/`)}>&#8593;</button>}
          <b>{dir === "trash" ? "Recycle Bin" : parts.join(" › ")}</b>
          {writable(dir) && (
            <>
              <button type="button" onClick={() => setNaming({ name: "", folder: false })}>New file</button>
              <button type="button" onClick={() => setNaming({ name: "", folder: true })}>New folder</button>
              <label className="xpl-upload">
                Upload
                <input type="file" onChange={upload} />
              </label>
            </>
          )}
        </div>
        {naming && (
          <form className="xpl-name" onSubmit={create}>
            <input autoFocus value={naming.name} maxLength={80} placeholder={naming.folder ? "Folder name" : "File name, e.g. notes.txt"} aria-label="Name" onChange={(e) => setNaming({ ...naming, name: e.target.value })} />
            <button type="submit">Create</button>
            <button type="button" onClick={() => setNaming(null)}>Cancel</button>
          </form>
        )}
        {error && <p className="ch-error" role="alert">{error}</p>}
        <div className="xpl-list">
          {dir === "trash"
            ? trashed.map((f) => (
                <div className="xpl-row" key={f.path}>
                  <span className="xpl-open">{f.path}</span>
                  <button type="button" onClick={() => call("sim_fs_action", { p_path: f.path, p_action: "restore" })}>Restore</button>
                  <button type="button" onClick={() => window.confirm(`Delete ${f.path} forever?`) && call("sim_fs_action", { p_path: f.path, p_action: "delete" })}>Delete forever</button>
                </div>
              ))
            : rows.map((r) => (
                <div className="xpl-row" key={r.path}>
                  <button type="button" className={`xpl-open${r.folder ? " is-folder" : ""}`} onClick={() => (r.folder ? setDir(r.path) : setOpenPath(r.path))}>
                    <i aria-hidden="true">{r.folder ? "📁" : "📄"}</i>
                    {r.name.replace(/\/$/, "")}
                  </button>
                  {!r.folder && files[r.path].task && <button type="button" onClick={() => onOpenTask(files[r.path].task)}>Open in Code Editor</button>}
                  {writable(r.path) && !files[r.path]?.readOnly && <button type="button" onClick={() => call("sim_fs_action", { p_path: r.path, p_action: "trash" })}>Delete</button>}
                </div>
              ))}
          {(dir === "trash" ? !trashed.length : !rows.length) && <p className="os-empty">This folder is empty.</p>}
        </div>
      </div>
    </div>
  );
}
