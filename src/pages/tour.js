// GuidedTour-u istənilən yerdən açmaq üçün
export function startTour() {
  window.dispatchEvent(new Event("devup:tour"));
}
