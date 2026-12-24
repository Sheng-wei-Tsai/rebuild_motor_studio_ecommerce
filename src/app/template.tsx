import { ViewTransition } from "react";

/** Remounts on every navigation, so each page is drawn forward like a drawer (see globals.css). */
export default function Template({ children }: { children: React.ReactNode }) {
  return <ViewTransition enter="page" exit="page" default="none">{children}</ViewTransition>;
}
