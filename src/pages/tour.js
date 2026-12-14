// GuidedTour-u istənilən yerdən açmaq üçün
// Tur başqa səhifədən istənəndə Dashboard açılana qədər gözləyir
let pending = false;
export const requestTour = () => {
  pending = true;
};
export const tourPending = () => pending;
export function startTour() {
  pending = false;
  window.dispatchEvent(new Event("devup:tour"));
}
