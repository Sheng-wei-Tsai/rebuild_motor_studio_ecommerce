import Image from "next/image";
import type { CSSProperties } from "react";
import type { Photo } from "@/lib/photos";

type Props = { photos: Photo[]; sizes: string };

/** One photo from lib/photos, with its real size and description. */
export function ShopPhoto({ photo, sizes, loading }: { photo: Photo; sizes: string; loading?: "eager" }) {
  return <Image src={photo.src} alt={photo.alt} width={photo.width} height={photo.height} sizes={sizes} loading={loading} />;
}

/** Photos side by side at the same height, uncropped. */
export function PhotoRow({ photos, sizes }: Props) {
  return (
    <div className="photo-row">
      {photos.map((p) => (
        <div key={p.src} style={{ "--r": p.width / p.height } as CSSProperties}>
          <ShopPhoto photo={p} sizes={sizes} />
        </div>
      ))}
    </div>
  );
}
