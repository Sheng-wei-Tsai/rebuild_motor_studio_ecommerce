import { paired } from "@/lib/languages";
import { Showroom, type PageProps } from "../../new/Showroom";
export const metadata = {
  title: { absolute: "New scooters in Taipei | Haofada Motor Studio" },
  alternates: paired("/new", true),
};
export default function Page(props: PageProps) {
  return <Showroom en {...props} />;
}
