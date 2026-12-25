import type { Metadata, Viewport } from "next";
import { connection } from "next/server";
import { PostApp } from "./PostApp";
import "./post.css";

export const metadata: Metadata = {
  title: "發文",
  description: "好發達車業店內使用。",
  robots: { index: false, follow: false },
  manifest: "/post/app.webmanifest",
  icons: { apple: "/post/apple-touch-icon.png" },
  appleWebApp: { capable: true, title: "發文", statusBarStyle: "black" },
  referrer: "no-referrer",
};
export const viewport: Viewport = { themeColor: "#0d0e10", viewportFit: "cover" };

export default async function PostPage() {
  // Rendered per visit: its scripts carry this visit's nonce (src/proxy.ts).
  await connection();
  return <PostApp />;
}
