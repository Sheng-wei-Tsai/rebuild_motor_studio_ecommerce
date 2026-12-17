import { Orders } from "@/components/Orders";
export const metadata = { title: "技師工作單（模擬）", robots: { index: false } };
export default function Page() {
  return <Orders role="tech" />;
}
