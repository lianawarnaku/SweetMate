export type CheckboxBurst = { x: number; y: number };
const listeners = new Set<(origin: CheckboxBurst) => void>();
export function emitCheckboxConfetti(origin: CheckboxBurst) {
  if (!Number.isFinite(origin.x) || !Number.isFinite(origin.y)) return;
  listeners.forEach(listener => listener(origin));
}
export function subscribeCheckboxConfetti(listener: (origin: CheckboxBurst) => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
