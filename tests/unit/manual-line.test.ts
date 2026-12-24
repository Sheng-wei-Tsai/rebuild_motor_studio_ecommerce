import { expect, test } from "vitest";
import { readNoteFields } from "@/lib/journal/note-fields";
import { manualRefLine } from "@/lib/manuals/ref";

test("a reference line copied from the manual library is read from the owner's note", () => {
  const ref = { title: "JET SL 保養手冊（2024） PDF 第 12 頁", url: "https://example.com/a.pdf#page=12" };
  expect(readNoteFields(`JET SL 換機油\n${manualRefLine(ref)}`)).toEqual({ text: "JET SL 換機油", genuineParts: [], manualRef: ref });
  expect(readNoteFields(manualRefLine({ title: "店內手冊" })).manualRef).toEqual({ title: "店內手冊" });
});
