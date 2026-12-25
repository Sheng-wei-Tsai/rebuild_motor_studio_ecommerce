import { Careers } from "@/components/Hiring";

export const metadata = {
  title: "台北天母機車技師招募",
  description: "好發達車業正在招募專業機車技師。查看天母門市、維修案例及電話應徵方式。",
  alternates: { canonical: "/careers", languages: { "zh-Hant": "/careers", en: "/en/careers" } },
};

export default function Page() {
  return <Careers />;
}
