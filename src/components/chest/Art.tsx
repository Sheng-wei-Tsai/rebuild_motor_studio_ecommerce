import type { StaticImageData } from "next/image";
import type { CSSProperties } from "react";
import signWebp from "../../../public/neon/sign.webp";
import haloWebp from "../../../public/neon/halo.webp";
import litFrameWebp from "../../../public/neon/lit-frame.webp";
import litNameWebp from "../../../public/neon/lit-name.webp";
import litRoadWebp from "../../../public/neon/lit-road.webp";
import litDaWebp from "../../../public/neon/lit-da.webp";
import pullWebp from "../../../public/neon/pull.webp";
import calendarWebp from "../../../public/neon/calendar.webp";
import phoneBodyWebp from "../../../public/neon/phone-body.webp";
import phoneHandsetWebp from "../../../public/neon/phone-handset.webp";
import phoneLeadWebp from "../../../public/neon/phone-lead.webp";
import glowWideWebp from "../../../public/neon/glow-wide.webp";
import glowTallWebp from "../../../public/neon/glow-tall.webp";

/** Pictures with soft transparency: AVIF is a quarter of the size of WebP here, and already as small as they are shown. Use URL assets for pre-encoded AVIF so only WebP needs image metadata. */
const art = {
  "sign": [new URL("../../../public/neon/sign.avif", import.meta.url).pathname, signWebp],
  "halo": [new URL("../../../public/neon/halo.avif", import.meta.url).pathname, haloWebp],
  "lit-frame": [new URL("../../../public/neon/lit-frame.avif", import.meta.url).pathname, litFrameWebp],
  "lit-name": [new URL("../../../public/neon/lit-name.avif", import.meta.url).pathname, litNameWebp],
  "lit-road": [new URL("../../../public/neon/lit-road.avif", import.meta.url).pathname, litRoadWebp],
  "lit-da": [new URL("../../../public/neon/lit-da.avif", import.meta.url).pathname, litDaWebp],
  "pull": [new URL("../../../public/neon/pull.avif", import.meta.url).pathname, pullWebp],
  "calendar": [new URL("../../../public/neon/calendar.avif", import.meta.url).pathname, calendarWebp],
  "phone-body": [new URL("../../../public/neon/phone-body.avif", import.meta.url).pathname, phoneBodyWebp],
  "phone-handset": [new URL("../../../public/neon/phone-handset.avif", import.meta.url).pathname, phoneHandsetWebp],
  "phone-lead": [new URL("../../../public/neon/phone-lead.avif", import.meta.url).pathname, phoneLeadWebp],
  "glow-wide": [new URL("../../../public/neon/glow-wide.avif", import.meta.url).pathname, glowWideWebp],
  "glow-tall": [new URL("../../../public/neon/glow-tall.avif", import.meta.url).pathname, glowTallWebp],
} satisfies Record<string, [string, StaticImageData]>;
export type ArtName = keyof typeof art;

type Props = { name: ArtName; className?: string; style?: CSSProperties; priority?: "high" | "low"; media?: { wide: ArtName } };

/** media: another picture for the wide layout. */
export function Art({ name, className, style, priority, media }: Props) {
  const [avif, webp] = art[name];
  const [wideAvif, wideWebp] = media ? art[media.wide] : [];
  return (
    <picture>
      {wideAvif && <source media="(min-width: 900px)" type="image/avif" srcSet={wideAvif} />}
      {wideWebp && <source media="(min-width: 900px)" srcSet={wideWebp.src} />}
      <source type="image/avif" srcSet={avif} />
      {/* not next/image: made in the size it is shown, and the optimiser would only make the transparency heavier */}
      <img className={className} style={style} src={webp.src} width={webp.width} height={webp.height} alt="" fetchPriority={priority} decoding="async" />
    </picture>
  );
}
