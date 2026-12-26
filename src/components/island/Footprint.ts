// Four more paving bays on the right. Keep the workshop and the left return fixed.
export const extension = 4 * 0.595;
export const buildingCenter = extension / 2;
export const rightTangent = 1.55 + extension;
export const rightWall = rightTangent + 1.9;
export const collectionBay = {
  x: 2.48, z: 0.36, width: 1.94, depth: 2.2, surface: 0.018,
  bikes: [{ x: 2.01, paint: 0xf1e6cd }, { x: 2.95, paint: 0x467fac }],
} as const;
