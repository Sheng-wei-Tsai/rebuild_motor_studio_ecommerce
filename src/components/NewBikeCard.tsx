import type { NewBike } from "@/types/content";
import { BikeArt } from "@/components/BikeArt";
import { Viewer360 } from "@/components/Viewer360";

export function NewBikeCard({ bike }: { bike: NewBike }) {
  const name = `${bike.brandCn} ${bike.model}`;
  return (
    <li className="new-bike">
      <div className="new-bike-image">
        {bike.frames360?.length ? (
          <Viewer360 frames={bike.frames360} alt={name} />
        ) : bike.imageUrl ? (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img src={bike.imageUrl} alt={name} loading="lazy" className={bike.flipImage ? "flip" : undefined} />
        ) : (
          <BikeArt brand={bike.brand} />
        )}
      </div>
      <h3>{bike.model}</h3>
      <p>{bike.displacementCc > 0 ? `${bike.displacementCc}cc` : "電動"}，{bike.year} 年式</p>
      <a className="text-link" href={bike.officialPageUrl} target="_blank" rel="noopener noreferrer" aria-label={`${name} 原廠規格`}>原廠規格</a>
    </li>
  );
}
