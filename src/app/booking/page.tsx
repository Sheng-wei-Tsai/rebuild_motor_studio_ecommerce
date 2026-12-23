import type { Metadata } from "next";
import { BookingForm } from "@/components/BookingForm";
import { TrackedLink } from "@/components/marketing/TrackedLink";
import { shopInfo } from "@/lib/data";
import { buildBookingSlots } from "@/lib/booking";
import { bookingPrefill } from "@/lib/check/options";

export const metadata: Metadata = {
  title: "電話預約",
  description: "預約好發達車業機車保養、維修、排氣定檢與看車服務。",
};

export default async function BookingPage({ searchParams }: { searchParams: Promise<{ service?: string; bike?: string | string[]; note?: string | string[] }> }) {
  const { service, ...query } = await searchParams;
  const prefill = bookingPrefill(query);
  const slots = buildBookingSlots();

  return (
    <>
      <section className="section">
        <div className="container">
          <div className="eyebrow">Booking · 電話預約</div>
          <h1 className="display" style={{ fontSize: "clamp(3rem, 7vw, 5rem)", margin: 0 }}>預約進廠</h1>
          <p className="lead">
            先在這裡整理需求，再致電 <TrackedLink event="booking_click" href={shopInfo.telHref}>{shopInfo.phone}</TrackedLink> 確認。選項僅供討論，資料只留在此頁。
          </p>
        </div>
      </section>
      <section className="section">
        <div className="container">
          <BookingForm key={JSON.stringify([service, prefill])} initial={service} prefill={prefill} slots={slots} />
        </div>
      </section>
    </>
  );
}
