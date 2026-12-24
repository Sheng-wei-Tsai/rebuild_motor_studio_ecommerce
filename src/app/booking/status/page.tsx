import type { Metadata } from "next";
import { LetteredHeading } from "@/components/Lettering";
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
    <section className="wall lit booking-status">
      <div className="container">
        <LetteredHeading id="status" text="我的預約" />
        <BookingStatusPanel />
      </div>
    </section>
  );
}
