import type { Metadata } from "next";
import { BookingStatusPanel } from "./BookingStatusPanel";

export const metadata: Metadata = {
  title: "預約狀態",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

// The link's key sits after "#", so the server never receives it with the page request.
export default function BookingStatusPage() {
  return (
    <section className="section">
      <div className="container" style={{ maxWidth: 760 }}>
        <div className="eyebrow">Booking · 預約狀態</div>
        <h1 className="display" style={{ fontSize: "clamp(2.4rem, 6vw, 4rem)", margin: "0 0 1.5rem" }}>我的預約</h1>
        <BookingStatusPanel />
      </div>
    </section>
  );
}
