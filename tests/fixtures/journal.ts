import type { JournalView } from "@/components/journal/view";
import { casePhoto } from "@/lib/photos";

/** Made-up posts for tests and screenshots only. The photos are the shop's own; nothing here is shown on the site. */
const PHOTOS = [
  "vespa-gts300-major-service/05", "carburetor-maintenance/05", "vespa-gts300-major-service/04", "valve-replacement/02", "vespa-gts300-major-service/10",
  "honda-ct125-brake-fluid/02", "vespa-gts300-major-service/13", "carburetor-maintenance/03", "vespa-gts300-major-service/07", "gsr-frame-restoration/02",
];
const JOBS: [model: string, tags: string[]][] = [
  ["六代勁戰", ["換機油", "傳動清潔"]], ["偉士牌", ["大保養"]], ["JET SL", ["煞車", "來令片"]], ["Many", ["皮帶", "火星塞"]], ["", ["輪胎"]],
  ["DRG", ["傳動清潔"]], ["Saluto", ["電瓶"]], ["勁戰", ["換機油"]], ["VJR", ["化油器"]], ["CT125", ["煞車"]],
];

export function journalFixture(count: number): JournalView[] {
  return Array.from({ length: count }, (_, i) => {
    const [bikeModel, serviceTags] = JOBS[i % JOBS.length];
    const date = new Date(Date.UTC(2026, 11, 20) - i * 3 * 864e5).toISOString().slice(0, 10);
    // every seventh post lost its photos, every fifth has only one
    const n = i % 7 === 4 ? 0 : i % 5 === 3 ? 1 : 2 + ((i * 3) % 6);
    return {
      id: `fixture-${i}`, source: "line", ownerRef: "fixture", batchDate: date, status: "published", rawNotes: "", bikeModel, serviceTags,
      title: `測試文章 ${bikeModel || "客人的車"}${serviceTags.join("、")}${i % 4 === 2 ? "，拆開檢查後重新組裝並試車" : ""}｜天母機車行`, slug: `fixture-${i}`,
      summary: `測試用的摘要。${bikeModel || "機車"}進廠做${serviceTags.join("、")}。`,
      bodyMarkdown: "## 施工紀錄\n\n測試用的內文，拆開檢查，清潔後重新組裝。\n\n確認磨耗情形，再決定要不要更換。\n\n## 組裝與試車\n\n依手冊鎖回扭力，試車確認。\n\n## 在天母、士林找機車行？\n\n歡迎先預約。",
      igCaption: "", igHashtags: [], igStatus: "skipped", igMediaId: null, plateChecked: true, publishedAt: `${date}T10:00:00.000Z`, createdAt: `${date}T10:00:00.000Z`, updatedAt: `${date}T10:00:00.000Z`,
      photos: Array.from({ length: n }, (_, k) => {
        const photo = casePhoto(`/cases/${PHOTOS[(i + k) % PHOTOS.length]}.jpg`, "");
        return { id: `fixture-${i}-${k}`, draftId: `fixture-${i}`, storagePath: "", publicUrl: photo.src, mimeType: "image/jpeg", width: photo.width, height: photo.height, sortOrder: k, exifStripped: true, createdAt: "" };
      }),
      genuineParts: [], manualRef: null, igPermalink: null,
      ...(i === 0 && { genuineParts: [{ name: "火星塞", partNo: "94700-00879" }, { name: "空氣濾清器" }], manualRef: { title: "測試用的維修手冊" }, igPermalink: "https://www.instagram.com/p/fixture/" }),
    };
  });
}
