import { Fragment } from "react";

const words = new Intl.Segmenter("zh-Hant", { granularity: "word" });

/** A long Chinese title that only wraps between words, never inside one such as 保養. */
export function Title({ children }: { children: string }) {
  const parts = [...words.segment(children)];
  return (
    <span className="title">
      {parts.map(({ segment, isWordLike }, i) => (
        <Fragment key={i}>
          {i > 0 && isWordLike && !/[（「《]$/.test(parts[i - 1].segment) && <wbr />}
          {segment}
        </Fragment>
      ))}
    </span>
  );
}
