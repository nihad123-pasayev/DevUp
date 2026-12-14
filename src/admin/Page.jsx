export default function Page({ title, text, state, children }) {
  return (
    <div className="ad-page">
      <header className="ad-head">
        <h1>{title}</h1>
        {text && <p>{text}</p>}
      </header>
      {state?.error && (
        <p className="ad-error" role="alert">
          {state.error}
        </p>
      )}
      {state?.loading ? <p className="ad-mute">Loading...</p> : children}
    </div>
  );
}
