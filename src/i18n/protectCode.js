// Brauzer tərcüməsi (Google Translate/Chrome) kodu və texniki hissələri dəyişməsin deyə
// həmin elementlərə translate="no" qoyur. Yeni render olunanlar üçün MutationObserver işləyir.
export const SELECTOR = [
  "pre", "code", "kbd", "samp", "textarea", "canvas",
  ".cm-editor", ".sp-wrapper", ".sp-layout", "[class*='sp-code']",
  ".ll-terminal", ".ll-editor", ".ll-code", ".lc-play-editor", ".pp-editor", ".pp-console", ".cp-editor",
  ".lq-code", ".fx-code", ".community-codeblock", ".notes-codeblock", ".ai-code-block", ".ai-inline-code",
  ".vf-code", ".settings-theme-preview",
  // Brend, sertifikat və ixtisas/texnologiya adları ingiliscə qalır
  ".lessons-stage-title", ".lessons-tab", ".lessons-card-field", "[class*='logo']", "[class*='brand']",
  ".cf-paper", ".cf-program", ".cf-name", ".brand", ".vf-brand", ".vf-logo",
  ".chip", ".settings-chip", ".notes-chip", ".resources-tags", ".community-tags",
].join(",");

function mark(root) {
  if (!root || root.nodeType !== 1) return;
  if (root.matches?.(SELECTOR)) root.setAttribute("translate", "no");
  root.querySelectorAll?.(SELECTOR).forEach((el) => el.setAttribute("translate", "no"));
}

export function protectCode() {
  if (typeof document === "undefined") return;
  mark(document.body);
  new MutationObserver((list) => {
    for (const m of list) m.addedNodes.forEach(mark);
  }).observe(document.body, { childList: true, subtree: true });
}
