import Image from "next/image";
import sizes from "@/lib/lettering.json";

type Id = keyof typeof sizes;

/** A large title cut like the shop sign (scripts/brand/lettering.py). Always put the same words beside it as text. */
export function Lettering({ id, ink, first }: { id: Id; ink?: boolean; first?: boolean }) {
  const { w, h } = sizes[id];
  return (
    <Image className="lettering" src={`/lettering/${id}${ink ? "-ink" : ""}.svg`} alt="" width={w} height={h}
      loading={first ? "eager" : "lazy"} fetchPriority={first ? "high" : undefined} />
  );
}

/** The usual page heading: real text for readers and search engines, lettering for the eye. */
export function LetteredHeading({ id, text, ink }: { id: Id; text: string; ink?: boolean }) {
  return (
    <h1 className={`lettered lettered-${id}`}>
      <span className="vh">{text}</span>
      <Lettering id={id} ink={ink} first />
    </h1>
  );
}
