import type { Metadata } from "next";
import { BookingsAdmin } from "./BookingsAdmin";

export const metadata: Metadata = {
  title: "預約管理",
  robots: { index: false, follow: false },
};

export default function BookingsAdminPage() {
  return <BookingsAdmin />;
}
