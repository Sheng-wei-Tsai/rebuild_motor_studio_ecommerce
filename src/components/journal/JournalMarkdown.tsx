import type { ReactNode } from "react";

// Minimal, injection-safe renderer for the copywriter's markdown subset:
// `## heading`, `### heading`, `- bullet`, and paragraphs. No raw HTML.
export function JournalMarkdown({ source }: { source: string }) {
  const blocks: ReactNode[] = [];
  let list: string[] = [];
  let para: string[] = [];
  const flush = () => {
    if (para.length) blocks.push(<p key={blocks.length}>{para.join(" ")}</p>);
    if (list.length)
      blocks.push(
        <ul key={blocks.length}>
          {list.map((item, i) => (
            <li key={i}>{item}</li>
          ))}
        </ul>,
      );
    para = [];
    list = [];
  };
  for (const raw of source.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) {
      flush();
      continue;
    }
    const heading = /^(#{2,3})\s+(.*)$/.exec(line);
    if (heading) {
      flush();
      blocks.push(
        heading[1].length === 2 ? <h2 key={blocks.length}>{heading[2]}</h2> : <h3 key={blocks.length}>{heading[2]}</h3>,
      );
      continue;
    }
    const bullet = /^[-*・]\s+(.*)$/.exec(line);
    if (bullet) {
      if (para.length) flush();
      list.push(bullet[1]);
      continue;
    }
    if (list.length) flush();
    para.push(line.replace(/^#\s+/, ""));
  }
  flush();
  return <div className="journal-prose">{blocks}</div>;
}
