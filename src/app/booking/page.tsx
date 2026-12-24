import type { Metadata } from "next";
import { BookingForm } from "@/components/BookingForm";
import { HoursTable } from "@/components/HoursTable";
import { LetteredHeading } from "@/components/Lettering";
import { TrackedLink } from "@/components/marketing/TrackedLink";
import { shopInfo } from "@/lib/data";
import { bookingDays, defaultDay, openDays, taipeiDay } from "@/lib/booking";
import { bookingIntake } from "@/lib/booking/config";
import { getBookingStore } from "@/lib/booking/store";
import { bookingPrefill } from "@/lib/check/options";
import { directionsUrl } from "@/lib/hours";
import "./booking.css";

export const metadata: Metadata = {
  title: "預約進廠",
  description: "預約好發達車業機車保養、維修、排氣定檢與看車服務。",
};

/** Null means phone only: intake closed, database unreachable, or nothing left. */
async function onlineBooking() {
  const intake = bookingIntake();
  const store = getBookingStore();
  if (!intake.open || !store) return null;
  try {
    const days = openDays(await store.load(taipeiDay(new Date()), "9999-12-31"), intake.capacity);
    return days.length > 0 ? { days, retentionDays: intake.retentionDays } : null;
  } catch {
    console.error("booking availability failed");
    return null;
  }
}

export default async function BookingPage({ searchParams }: { searchParams: Promise<{ service?: string; bike?: string | string[]; note?: string | string[] }> }) {
  const { service, ...query } = await searchParams;
  const prefill = bookingPrefill(query);
  const online = await onlineBooking();
  const days = online?.days ?? bookingDays();
  const phone = <TrackedLink event="booking_click" href={shopInfo.telHref}>{shopInfo.phone}</TrackedLink>;

  return (
    <div className="wall lit booking">
      <div className="container">
      <header className="booking-head">
        <LetteredHeading id="booking" text="預約進廠" />
        <p>
          {online
            ? <>送出後由門市確認時段，收到確認才算約好。急件請直接致電 {phone}。</>
            : <>先在這裡整理需求，再致電 {phone} 確認。選項僅供討論，資料只留在此頁。</>}
        </p>
      </header>
      <BookingForm key={JSON.stringify([service, prefill])} initial={service} prefill={prefill}
        days={days} firstDate={defaultDay(days).isoDate} online={online && { retentionDays: online.retentionDays }} />
      <aside className="booking-side">
        <h2>營業時間</h2>
        <HoursTable />
        <h2>地址</h2>
        <p>{shopInfo.addressCn}</p>
        <p><a className="text-link" href={directionsUrl} target="_blank" rel="noopener noreferrer">開 Google 地圖導航</a></p>
      </aside>
      </div>
    </div>
  );
}
