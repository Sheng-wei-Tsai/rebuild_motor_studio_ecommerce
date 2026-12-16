import type { Metadata } from "next";
import { BookingForm } from "@/components/BookingForm";
import { shopInfo } from "@/lib/data";
import { buildBookingSlots } from "@/lib/booking";

export const metadata: Metadata = {
  title: "電話預約",
  description: "預約好發達車業機車保養、維修、排氣定檢與看車服務。",
};

export default async function BookingPage({ searchParams }: { searchParams: Promise<{ service?: string }> }) {
  const { service } = await searchParams;
  const slots = buildBookingSlots();

  return (
    <>
      <section className="section">
        <div className="container">
          <div className="eyebrow">Booking · 電話預約</div>
          <h1 className="display" style={{ fontSize: "clamp(3rem, 7vw, 5rem)", margin: 0 }}>預約進廠</h1>
          <p className="lead">
            先在這裡整理需求，再致電 <a href={shopInfo.telHref}>{shopInfo.phone}</a> 確認。選項僅供討論，資料只留在此頁。
          </p>
        </div>
      </section>
      <section className="section">
        <div className="container">
          <BookingForm key={service} initial={service} slots={slots} />
        </div>
      </section>
    </>
  );
}
