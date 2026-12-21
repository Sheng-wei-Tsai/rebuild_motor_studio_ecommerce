import { handleShortcutUpload } from "@/lib/journal/shortcut";

// iPhone Shortcuts "Get Contents of URL" upload (multipart/form-data or JSON).
// Requires `Authorization: Bearer <JOURNAL_SHORTCUT_TOKEN>`.
export const maxDuration = 60;

export async function POST(request: Request) {
  return handleShortcutUpload(request);
}
