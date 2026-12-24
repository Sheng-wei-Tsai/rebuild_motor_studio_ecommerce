import type { IgStatus, JournalPhoto, JournalSource } from "@/lib/journal/types";

export type VehicleKind = "used" | "new";
export type VehicleStatus = "draft" | "published" | "sold" | "unlisted" | "cancelled";

/** null means the shop did not say. It is shown as 請洽門市, never filled in. */
export type VehicleFacts = {
  name: string;
  brand: string;
  year: number | null;
  displacementCc: number | null;
  mileageKm: number | null;
  priceTwd: number | null;
  color: string;
  note: string;
};

export type VehiclePhoto = Omit<JournalPhoto, "draftId"> & { vehicleId: string };

export type Vehicle = VehicleFacts & {
  id: string;
  kind: VehicleKind;
  status: VehicleStatus;
  source: JournalSource;
  ownerRef: string;
  /** Numbers in the message that could mean more than one thing. */
  unresolved: string[];
  /** The matching bike in the static catalogue (new bikes only). */
  catalogId: string | null;
  plateChecked: boolean;
  igStatus: IgStatus;
  igPermalink: string | null;
  publishedAt: string | null;
  soldAt: string | null;
  createdAt: string;
  updatedAt: string;
  photos: VehiclePhoto[];
};

/** What the public pages receive: no owner reference, no working notes. */
export type PublicVehicle = VehicleFacts & {
  id: string;
  kind: VehicleKind;
  sold: boolean;
  catalogId: string | null;
  igPermalink: string | null;
  publishedAt: string | null;
  updatedAt: string;
  photos: { id: string; src: string; width: number; height: number }[];
};

export const ASK_SHOP = "請洽門市";
export const KIND_NAME: Record<VehicleKind, string> = { used: "二手車", new: "新車" };
export const STATUS_NAME: Record<VehicleStatus, string> = {
  draft: "草稿",
  published: "上架中",
  sold: "已售出",
  unlisted: "已下架",
  cancelled: "已取消",
};

export const vehiclePath = (v: { kind: VehicleKind; id: string }) => `/${v.kind === "used" ? "used-bikes" : "new"}/${v.id}`;
export const priceText = (price: number | null) => (price === null ? ASK_SHOP : `NT$ ${price.toLocaleString("en-US")}`);
export const mileageText = (km: number | null) => (km === null ? ASK_SHOP : `${km.toLocaleString("en-US")} 公里`);

/** Every fact in the order it is shown. `asks` marks the ones the website answers with 請洽門市 when empty. */
export function factRows(v: VehicleFacts & { kind: VehicleKind }): { label: string; value: string; asks: boolean }[] {
  return [
    { label: "價格", value: v.priceTwd === null ? "" : priceText(v.priceTwd), asks: true },
    { label: "年份", value: v.year === null ? "" : `${v.year} 年`, asks: true },
    ...(v.kind === "used" ? [{ label: "里程", value: v.mileageKm === null ? "" : mileageText(v.mileageKm), asks: true }] : []),
    { label: "排氣量", value: v.displacementCc === null ? "" : `${v.displacementCc} cc`, asks: false },
    { label: "車色", value: v.color, asks: false },
  ];
}
