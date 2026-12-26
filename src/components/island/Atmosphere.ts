import * as T from "three";
import type { Conditions } from "./weather";

export function atmosphere(
  scene: T.Scene,
  sun: T.DirectionalLight,
  rim: T.DirectionalLight,
  sky: T.HemisphereLight,
) {
  const lamps = scene.children
    .filter((o): o is T.PointLight => o instanceof T.PointLight)
    .map((light) => ({ light, base: light.intensity }));
  const halos = scene.children
    .filter((o): o is T.Sprite => o instanceof T.Sprite)
    .map((s) => ({ s, base: s.material.opacity }));
  const drops = new T.BufferGeometry();
  const lines = new Float32Array(6 * 620);
  const position = new T.BufferAttribute(lines, 3);
  drops.setAttribute("position", position);
  const rain = new T.LineSegments(
    drops,
    new T.LineBasicMaterial({
      color: 0xcceaff,
      transparent: true,
      opacity: 0.46,
      depthWrite: false,
    }),
  );
  rain.frustumCulled = false;
  scene.add(rain);
  const wet = new T.Mesh(
    new T.PlaneGeometry(11.24, 7.16),
    new T.MeshPhongMaterial({
      color: 0x4b7290,
      specular: 0xffffff,
      shininess: 15,
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
    }),
  );
  wet.rotation.x = -Math.PI / 2;
  wet.position.set(0, 0.012, -0.18);
  scene.add(wet);
  let last: Conditions | undefined;
  return (time: number, weather: Conditions) => {
    const { daylight: d, angle, height, clouds: c, rain: r, wind } = weather;
    if (last !== weather) {
      last = weather;
      const sunset = (1 - Math.min(1, Math.max(0, height * 3))) * d * (1 - c);
      sun.color
        .set(0xfff0d9)
        .lerp(new T.Color(0xff9954), sunset)
        .lerp(new T.Color(0xadc7ff), Math.max(1 - d, c * 0.65));
      sun.position.set(-14 * Math.sin(angle), 5 + 15 * Math.max(height, 0), 8);
      sun.intensity = 0.24 + d * 3.1 * (1 - 0.81 * c);
      sun.shadow.radius = 3 + 6 * c;
      sky.intensity = 0.29 + d * (0.79 + 0.22 * c);
      sky.color.set(0x718dc5).lerp(new T.Color(0xe0efff), d);
      rim.intensity = 0.89 + d * 0.68;
      for (const { light, base } of lamps)
        light.intensity = base * (1.12 - d * 0.51 + c * 0.12);
      for (const { s, base } of halos)
        s.material.opacity = base * (1.1 - 0.63 * d + 0.12 * c);
      rain.visible = wet.visible = r;
    }
    if (!r) return;
    for (let i = 0; i < 620; i++) {
      const y = 13 * (1 - ((i * 0.754878 + time * 0.75) % 1));
      const slope = 0.03 + Math.min(wind, 12) * 0.016;
      const x =
        11.2 *
        (((i * 0.618034 + ((13 - y) * slope) / (0.24 * 11.2)) % 1) - 0.5);
      const z = 8.6 * ((i * 0.41278) % 1) - 3.75;

      // Hide streaks as soon as they hit the roof or the side canopy.
      const inside = Math.abs(x) < 3.64 && z < 3.08 && z > -2.9;
      const roof = inside
        ? Math.abs(x + 0.64) < 2.46 && z < 2.1 && z > -2.67
          ? 10.84
          : 7.34
        : Math.abs(x - 4.56) < 0.84 && Math.abs(z - 0.22) < 1.6
          ? 1.38
          : 0;
      const j = i * 2;
      position.setXYZ(j, x, y, z);
      position.setXYZ(
        j + 1,
        x + (y > roof + 0.26 ? slope : 0),
        y > roof + 0.26 ? y - 0.24 : y,
        z,
      );
    }
    position.needsUpdate = true;
  };
}
