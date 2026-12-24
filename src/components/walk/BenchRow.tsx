import { getImageProps } from "next/image";
// imported, so that a new picture gets a new address
import canTall from "../../../public/chest/row-can-tall.webp";
import canWide from "../../../public/chest/row-can-wide.webp";
import takenTall from "../../../public/chest/row-taken-tall.webp";
import takenWide from "../../../public/chest/row-taken-wide.webp";
import rowTall from "../../../public/chest/row-tall.webp";
import rowWide from "../../../public/chest/row-wide.webp";
import "./walk.css";

const WIDE = "(min-width: 900px)";
const row = { wide: rowWide, tall: rowTall };
const taken = { wide: takenWide, tall: takenTall };
const can = { wide: canWide, tall: canTall };

function Shot({ of, sizes = ["max(100vw, 1500px)", "(max-width: 480px) 200vw, 920px"] }: { of: typeof row; sizes?: [wide: string, tall: string] }) {
  const { props: w } = getImageProps({ src: of.wide, alt: "", quality: 75, sizes: sizes[0] });
  const { props: t } = getImageProps({ src: of.tall, alt: "", quality: 75, sizes: sizes[1] });
  return (
    <picture>
      <source media={WIDE} srcSet={w.srcSet} sizes={w.sizes} width={w.width} height={w.height} />
      {/* eslint-disable-next-line jsx-a11y/alt-text -- alt comes from getImageProps */}
      <img {...t} />
    </picture>
  );
}

/** The last frame of the walk down to the bench, filling its parent. taken: without the middle can. */
export function BenchRow({ taken: gone }: { taken?: boolean }) {
  return <div className="bench-row" aria-hidden="true"><Shot of={gone ? taken : row} /></div>;
}

/** The middle can by itself, standing where it stands in the row. */
export function BenchCan({ className = "" }: { className?: string }) {
  return <div className={`bench-can ${className}`} aria-hidden="true"><Shot of={can} sizes={["300px", "160px"]} /></div>;
}

/** The same picture laid over the hero, sharp when it has grown. */
export function WalkShot() {
  return <div className="walk-shot" aria-hidden="true"><Shot of={row} /></div>;
}
