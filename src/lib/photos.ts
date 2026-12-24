// Pixel sizes, so photos can be laid out uncropped without layout shift.
// Case photos come straight from a phone: 4:3, either way up.
const PORTRAIT: Record<string, string[]> = {
  "gsr-frame-restoration": ["01", "02", "03"],
  "honda-ct125-brake-fluid": ["02", "03", "04"],
  "valve-replacement": ["01", "02", "03"],
  "vespa-gts300-major-service": ["02", "03", "05", "12", "13", "15", "16", "17", "18"],
};

export type Photo = { src: string; width: number; height: number; alt: string };

export function casePhoto(src: string, alt: string): Photo {
  const [, , folder, file] = src.split("/");
  const portrait = PORTRAIT[folder]?.includes(file.replace(".jpg", ""));
  return { src, alt, width: portrait ? 600 : 800, height: portrait ? 800 : 600 };
}

const owner = (file: string, width: number, height: number, alt: string): Photo => ({ src: `/assets/owner/${file}.jpg`, width, height, alt });

/** The owner's own photos of the shop. */
export const shopPhotos = {
  bench: owner("191031-0001_orig", 720, 960, "牆上的好發達六角招牌，師傅在工作台前整理零件"),
  exhaust: owner("191031-0002_orig", 720, 960, "師傅蹲在白色偉士牌後方安裝排氣管"),
  lift: owner("191031-0004_orig", 750, 674, "師傅在升降台前修車，前方停著客人的速克達"),
  shelves: owner("191104-0002_orig", 1100, 620, "店裡的零件架，放著機油、輪胎和一盒盒分類好的零件"),
  plaque: owner("191104-0003_orig", 828, 1031, "玻璃上的牌子：機車排氣檢驗站，好發達車業辦理"),
  door: owner("191104-0005_orig", 800, 800, "從店內往街上看，師傅站在一台機車旁"),
  // Cropped from 191104-0006 to leave out a customer's plate.
  bay: owner("191104-0006_crop", 530, 800, "工作區：排氣檢驗設備、工具櫃和牆上的六角招牌"),
};
