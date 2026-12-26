// The full deck and its loading ramp stay on the street-side rubber mat.
export const serviceLift = { x: -0.48, y: 0.3, z: 2.05, width: 2.32 } as const;

// The mechanic steps onto this inclined plate to reach the exhaust.
export const footplate = {
  x: serviceLift.x - 0.5, y: 0.005, z: 3.15, width: 1.9, height: 0.06, depth: 0.97, pitch: 0.045,
} as const;
