import type { Metadata } from "next";
import { paired } from "@/lib/languages";
import { Showroom, type PageProps } from "./Showroom";
export const metadata: Metadata = {
  alternates: paired("/new"),
  title: "新車展示",
  description: "三陽 SYM、光陽 KYMCO、山葉 YAMAHA 車款一覽。規格請看原廠頁面，售價與供車請洽好發達車業。",
};

export default function NewBikesPage(props: PageProps) {
  return <Showroom {...props} />;
}
