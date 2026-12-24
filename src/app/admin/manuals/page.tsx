import type { Metadata } from "next";
import { Suspense } from "react";
import { ManualsAdmin } from "./ManualsAdmin";

export const metadata: Metadata = {
  title: "原廠手冊查詢",
  robots: { index: false, follow: false },
};

export default function ManualsPage() {
  return (
    <Suspense>
      <ManualsAdmin />
    </Suspense>
  );
}
