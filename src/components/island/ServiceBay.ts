// The right edge of the service lift follows the black glass partition.
export const doorLineX = 1.32;
const width = 2.32;
export const serviceLift = { x: doorLineX - width / 2, y: 0.3, z: 2.05, width } as const;

// The mechanic steps onto this inclined plate to reach the exhaust.
export const footplate = {
  x: serviceLift.x - 0.5, y: 0.005, z: 3.15, width: 1.9, height: 0.06, depth: 0.97, pitch: 0.045,
} as const;
