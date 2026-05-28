import type { Metadata } from "next";
import { BookingForm } from "@/components/BookingForm";
import { buildBookingSlots } from "@/lib/booking";

export const metadata: Metadata = {
  title: "線上預約",
  description: "預約好發達車業機車保養、維修、排氣定檢與看車服務。",
};

export default function BookingPage() {
  const slots = buildBookingSlots();

  return (
    <>
      <section className="section">
        <div className="container">
          <div className="eyebrow">Booking · 線上預約</div>
          <h1 className="display" style={{ fontSize: "clamp(3rem, 7vw, 5rem)", margin: 0 }}>預約進廠</h1>
          <p className="lead">
            這是可提交的 production form。現在會呼叫本機 API 驗證並回傳確認碼；正式通知需要你的 LINE/Email 服務決策。
          </p>
        </div>
      </section>
      <section className="section">
        <div className="container">
          <BookingForm slots={slots} />
        </div>
      </section>
    </>
  );
}
