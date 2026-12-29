// Brauzer tərcüməsi (Google Translate/Chrome) kodu və texniki hissələri dəyişməsin deyə
// həmin elementlərə translate="no" qoyur. Yeni render olunanlar üçün MutationObserver işləyir.
export const SELECTOR = [
  "pre", "code", "kbd", "samp", "textarea", "canvas",
  ".cm-editor", ".sp-wrapper", ".sp-layout", "[class*='sp-code']",
  ".ll-terminal", ".ll-editor", ".ll-code", ".lc-play-editor", ".pp-editor", ".pp-console", ".cp-editor",
  ".lq-code", ".fx-code", ".community-codeblock", ".notes-codeblock", ".ai-code-block", ".ai-inline-code",
  ".vf-code", ".settings-theme-preview",
  // AI cavabı hərf-hərf yazılır; tərcüməçi yarımçıq mətni dəyişəndə parçalar təkrarlanır
  ".ai-msg-bot",
  // Brend, sertifikat və ixtisas/texnologiya adları ingiliscə qalır
  ".lessons-stage-title", ".lessons-tab", ".lessons-card-field", "[class*='logo']", "[class*='brand']",
  ".cf-paper", ".cf-program", ".cf-name", ".brand", ".vf-brand", ".vf-logo",
  ".chip", ".settings-chip", ".notes-chip", ".resources-tags", ".community-tags",
  ".term", ".tech-pill", ".rm-top", ".rm-tabs",
].join(",");

// Hansı elementdə olmasından asılı olmayaraq ingiliscə qalan adlar (ixtisas, texnologiya, xidmət)
const NAMES = new Set([
  "Web", "Backend", "Mobile", "Cybersecurity", "Data", "Artificial Intelligence", "DevOps", "DevOps & Cloud", "Security", "AI",
  "HTML", "CSS", "JavaScript", "TypeScript", "React", "Next.js", "Git", "Node.js", "Redis", "Supabase",
  "React Native", "Flutter", "AWS", "Docker", "SQL", "Python", "DevUp", "Google", "GitHub", "English",
]);
const NUMBER = /^[\d\s.,:/%+-]*\d[\d\s.,:/%+-]*$/;
const EMAIL = /^[\w.+-]+@[\w-]+(\.[\w-]+)+$/;

function markNames(root) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let node = walker.currentNode; node; node = walker.nextNode()) {
    if (node.nodeType !== 3) continue;
    const text = node.textContent.trim();
    const el = node.parentElement;
    // Rəqəm dəyişəndə (sayğac, faiz) tərcüməçi onu dondurmasın
    const number = el && el.children.length === 0 && NUMBER.test(el.textContent.trim());
    if (NAMES.has(text) || EMAIL.test(text) || number) el?.setAttribute("translate", "no");
  }
}

function mark(root) {
  if (!root) return;
  if (root.nodeType === 3) return markNames(root.parentElement || root);
  if (root.nodeType !== 1) return;
  if (root.matches?.(SELECTOR)) root.setAttribute("translate", "no");
  root.querySelectorAll?.(SELECTOR).forEach((el) => el.setAttribute("translate", "no"));
  markNames(root);
}

// Tərcüməçi mətn düyünlərini dəyişəndə React onları silərkən/əlavə edərkən çökməsin
function guardDom() {
  const remove = Node.prototype.removeChild;
  Node.prototype.removeChild = function (child) {
    if (child.parentNode !== this) return child;
    return remove.call(this, child);
  };
  const insert = Node.prototype.insertBefore;
  Node.prototype.insertBefore = function (node, ref) {
    return insert.call(this, node, ref && ref.parentNode !== this ? null : ref);
  };
}

export function protectCode() {
  if (typeof document === "undefined") return;
  guardDom();
  mark(document.body);
  new MutationObserver((list) => {
    for (const m of list) m.addedNodes.forEach(mark);
  }).observe(document.body, { childList: true, subtree: true });
}
