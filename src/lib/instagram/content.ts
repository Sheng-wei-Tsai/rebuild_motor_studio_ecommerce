// What one post contains, for a journal article or a bike. Read fresh from the
// store on every attempt, and only if the owner has confirmed the photos.

import { getDraft } from "@/lib/journal/store";
import { shopInfo } from "@/lib/data";
import { CAPTION_MAX, CAROUSEL_MAX, HASHTAG_MAX } from "@/lib/instagram/client";
import { getVehicle } from "@/lib/vehicles/store";
import { factRows, KIND_NAME, type VehicleFacts, type VehicleKind } from "@/lib/vehicles/types";

export type PostKind = "journal" | "vehicle";
export type PostContent = { caption: string; photos: { id: string; alt: string }[]; path: string; title: string };

export function vehicleCaption(v: VehicleFacts & { kind: VehicleKind }): string {
  const facts = factRows(v).filter((f) => f.value).map((f) => `${f.label}：${f.value}`);
  const tag = v.name.replace(/[^\p{L}\p{N}]/gu, "");
  return [
    `${KIND_NAME[v.kind]}｜${v.name}`,
    facts.join("\n"),
    v.note,
    v.priceTwd === null ? "價格請洽門市。" : "",
    `看車請先來電 ${shopInfo.phone}，確認車子還在店裡。\n好發達車業｜台北士林・天母`,
    ["#好發達車業", "#天母機車行", v.kind === "used" ? "#二手機車" : "#新車", ...(tag ? [`#${tag}`] : [])].join(" "),
  ].filter(Boolean).join("\n\n");
}

function fit(caption: string, hashtags: string[] = []): string {
  const tags = hashtags.slice(0, HASHTAG_MAX).join(" ");
  const room = CAPTION_MAX - (tags ? tags.length + 2 : 0);
  // A bare @ would tag, and notify, a stranger's account.
  const text = caption.replace(/@/g, "＠");
  return [text.length > room ? `${text.slice(0, room - 1)}…` : text, tags].filter(Boolean).join("\n\n");
}

export async function postContent(kind: PostKind, id: string): Promise<PostContent | null> {
  if (kind === "journal") {
    const d = await getDraft(id);
    if (!d || d.status !== "published" || !d.plateChecked || !d.photos.length) return null;
    const title = d.title.split("｜")[0];
    return {
      caption: fit(d.igCaption || title, d.igHashtags),
      photos: d.photos.slice(0, CAROUSEL_MAX).map((p, i) => ({ id: p.id, alt: `${title} 施工照片 ${i + 1}` })),
      path: `/journal/${d.slug}`, title,
    };
  }
  const v = await getVehicle(id);
  if (!v || v.status !== "published" || !v.plateChecked || !v.photos.length) return null;
  return {
    caption: fit(vehicleCaption(v)),
    photos: v.photos.slice(0, CAROUSEL_MAX).map((p, i) => ({ id: p.id, alt: `${v.name} 照片 ${i + 1}` })),
    path: v.kind === "used" ? `/used-bikes/${v.id}` : `/new/${v.id}`, title: v.name,
  };
}

