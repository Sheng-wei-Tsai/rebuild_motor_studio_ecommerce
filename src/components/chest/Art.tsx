import type { StaticImageData } from "next/image";
import type { CSSProperties } from "react";
import signAvif from "../../../public/neon/sign.avif";
import signWebp from "../../../public/neon/sign.webp";
import haloAvif from "../../../public/neon/halo.avif";
import haloWebp from "../../../public/neon/halo.webp";
import litFrameAvif from "../../../public/neon/lit-frame.avif";
import litFrameWebp from "../../../public/neon/lit-frame.webp";
import litNameAvif from "../../../public/neon/lit-name.avif";
import litNameWebp from "../../../public/neon/lit-name.webp";
import litRoadAvif from "../../../public/neon/lit-road.avif";
import litRoadWebp from "../../../public/neon/lit-road.webp";
import litDaAvif from "../../../public/neon/lit-da.avif";
import litDaWebp from "../../../public/neon/lit-da.webp";
import pullAvif from "../../../public/neon/pull.avif";
import pullWebp from "../../../public/neon/pull.webp";
import calendarAvif from "../../../public/neon/calendar.avif";
import calendarWebp from "../../../public/neon/calendar.webp";
import phoneBodyAvif from "../../../public/neon/phone-body.avif";
import phoneBodyWebp from "../../../public/neon/phone-body.webp";
import phoneHandsetAvif from "../../../public/neon/phone-handset.avif";
import phoneHandsetWebp from "../../../public/neon/phone-handset.webp";
import phoneLeadAvif from "../../../public/neon/phone-lead.avif";
import phoneLeadWebp from "../../../public/neon/phone-lead.webp";
import glowWideAvif from "../../../public/neon/glow-wide.avif";
import glowWideWebp from "../../../public/neon/glow-wide.webp";
import glowTallAvif from "../../../public/neon/glow-tall.avif";
import glowTallWebp from "../../../public/neon/glow-tall.webp";

/** Pictures with soft transparency: AVIF is a quarter of the size of WebP here, and already as small as they are shown. Imported, so that a new picture gets a new address. */
const art = {
  "sign": [signAvif, signWebp],
  "halo": [haloAvif, haloWebp],
  "lit-frame": [litFrameAvif, litFrameWebp],
  "lit-name": [litNameAvif, litNameWebp],
  "lit-road": [litRoadAvif, litRoadWebp],
  "lit-da": [litDaAvif, litDaWebp],
  "pull": [pullAvif, pullWebp],
  "calendar": [calendarAvif, calendarWebp],
  "phone-body": [phoneBodyAvif, phoneBodyWebp],
  "phone-handset": [phoneHandsetAvif, phoneHandsetWebp],
  "phone-lead": [phoneLeadAvif, phoneLeadWebp],
  "glow-wide": [glowWideAvif, glowWideWebp],
  "glow-tall": [glowTallAvif, glowTallWebp],
} satisfies Record<string, [StaticImageData, StaticImageData]>;
export type ArtName = keyof typeof art;

type Props = { name: ArtName; className?: string; style?: CSSProperties; priority?: "high" | "low"; media?: { wide: ArtName } };

/** media: another picture for the wide layout. */
export function Art({ name, className, style, priority, media }: Props) {
  const [avif, webp] = art[name];
  const [wideAvif, wideWebp] = media ? art[media.wide] : [];
  return (
    <picture>
      {wideAvif && <source media="(min-width: 900px)" type="image/avif" srcSet={wideAvif.src} />}
      {wideWebp && <source media="(min-width: 900px)" srcSet={wideWebp.src} />}
      <source type="image/avif" srcSet={avif.src} />
      {/* not next/image: made in the size it is shown, and the optimiser would only make the transparency heavier */}
      <img className={className} style={style} src={webp.src} width={webp.width} height={webp.height} alt="" fetchPriority={priority} decoding="async" />
    </picture>
  );
}
