import { getImageProps } from "next/image";
import "./walk.css";

const WIDE = "(min-width: 900px)";
const sizes = { wide: { width: 3200, height: 1389, sizes: "max(100vw, 1500px)" }, tall: { width: 1600, height: 1969, sizes: "(max-width: 480px) 200vw, 920px" } };

function Shot({ name }: { name: string }) {
  const { props: w } = getImageProps({ src: `/chest/${name}-wide.webp`, alt: "", quality: 75, ...sizes.wide });
  const { props: t } = getImageProps({ src: `/chest/${name}-tall.webp`, alt: "", quality: 75, ...sizes.tall });
  return (
    <picture>
      <source media={WIDE} srcSet={w.srcSet} sizes={w.sizes} width={w.width} height={w.height} />
      {/* eslint-disable-next-line jsx-a11y/alt-text -- alt comes from getImageProps */}
      <img {...t} />
    </picture>
  );
}

/** The last frame of the walk down to the bench, filling its parent. taken: without the middle can. */
export function BenchRow({ taken }: { taken?: boolean }) {
  return <div className="bench-row" aria-hidden="true"><Shot name={taken ? "row-taken" : "row"} /></div>;
}

/** The middle can by itself, standing where it stands in the row. */
export function BenchCan({ className = "" }: { className?: string }) {
  const { props } = getImageProps({ src: "/chest/row-can.webp", alt: "", quality: 75, width: 800, height: 1728, sizes: "(max-width: 899px) 160px, 300px" });
  return (
    <div className={`bench-can ${className}`} aria-hidden="true">
      {/* eslint-disable-next-line jsx-a11y/alt-text, @next/next/no-img-element -- alt comes from getImageProps */}
      <img {...props} />
    </div>
  );
}

/** The same picture laid over the hero, sharp when it has grown. */
export function WalkShot() {
  return <div className="walk-shot" aria-hidden="true"><Shot name="row" /></div>;
}
