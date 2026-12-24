import type { Metadata } from "next";
import { BookingStatusPanel } from "./BookingStatusPanel";
import "../booking.css";

export const metadata: Metadata = {
  title: "預約狀態",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

// The link's key sits after "#", so the server never receives it with the page request.
export default function BookingStatusPage() {
  return (
    <section className="container booking-status">
      <h1>我的預約</h1>
      <BookingStatusPanel />
    </section>
  );
}
