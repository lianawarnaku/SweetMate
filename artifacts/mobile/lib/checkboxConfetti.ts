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

/** Capture web geometry synchronously, before completion detaches the old row. */
export function measureCheckboxCenter(anchor: {
  getBoundingClientRect?: () => { left: number; top: number; width: number; height: number };
  measureInWindow: (done: (x: number, y: number, width: number, height: number) => void) => void;
} | null, done: (origin: CheckboxBurst) => void) {
  if (!anchor) return;
  const measured = (x: number, y: number, width: number, height: number) => {
    if (width > 0 && height > 0) done({ x: x + width / 2, y: y + height / 2 });
  };
  if (anchor.getBoundingClientRect) {
    const { left, top, width, height } = anchor.getBoundingClientRect();
    measured(left, top, width, height);
  } else anchor.measureInWindow(measured);
}
