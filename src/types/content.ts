export type Brand = {
  id: string;
  name: string;
  nameCn: string;
  color: string;
  established: string;
};

export type Service = {
  id: string;
  nameCn: string;
  /** What riders call it at the counter. Used on the public pages. */
  plainName: string;
  nameEn: string;
  description: string;
  duration: string;
  price: string;
  brandCoverage: string;
};

export type UsedBike = {
  id: string;
  lot: number;
  brand: string;
  nameCn: string;
  nameEn: string;
  year: number;
  price: number;
  mileageKm: number;
  displacementCc: number;
  condition: "A" | "B" | "C";
  color: string;
  tags: string[];
};

export type Product = {
  id: string;
  nameCn: string;
  nameEn: string;
  brandCoverage: string;
  category: string;
};

export type ShopInfo = {
  nameCn: string;
  nameEn: string;
  addressCn: string;
  addressEn: string;
  phone: string;
  telHref: string;
  /** Empty until the owner confirms it. LINE_OFFICIAL_ACCOUNT_ID takes precedence. */
  lineOfficialId: string;
  hoursWeekday: string;
  hoursSaturday: string;
  hoursSunday: string;
  established: string;
  founderHistory: string;
  tools: string;
  mottoCn: string;
  mottoEn: string;
  taglineCn: string;
  taglineEn: string;
  latitude: number;
  longitude: number;
};

export type NewBikeType = "scooter" | "naked" | "sport" | "adv" | "touring" | "classic" | "electric";

export type NewBike = {
  id: string;
  brand: string;
  brandCn: string;
  model: string;
  nameCn: string;
  type: NewBikeType;
  displacementCc: number;
  year: number;
  imageUrl: string | null;
  frames360: string[] | null;
  officialPageUrl: string;
  tags: string[];
  flipImage?: boolean;
};

export type ContentDecision = {
  key: string;
  label: string;
  currentValue: string;
  status: "confirmed" | "needs-confirmation";
  note: string;
};
