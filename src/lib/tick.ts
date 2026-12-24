/** A short tap under the finger when something clicks into place. Phones only, and only after a touch. */
export function tick(ms: number) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(ms);
}
