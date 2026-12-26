import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { BookingDay, BookingFieldErrors, BookingStatus } from "@/lib/booking";
import type { LinkBooking } from "@/lib/booking/http";
import { newBookingToken } from "@/lib/booking/token";
import { LIMITS } from "@/lib/check/options";
import { brands, shopInfo } from "@/lib/data";
import "./appointment.css";

export type RequestReceipt = { booking: LinkBooking; token: string };
const statuses: Record<BookingStatus, string> = {
  pending: "Request received · Waiting for confirmation",
  confirmed: "Visit confirmed",
  cancelled: "Visit cancelled",
  reschedule_requested: "Please choose another time",
  completed: "Visit completed",
  no_show: "Visit missed",
};

export function Receipt({ booking, token }: RequestReceipt) {
  const [feedback, setFeedback] = useState("");
  const path = `/booking/status#${token}`;
  return (
    <section className="job-sheet enamel" role="status">
      <h2>{statuses[booking.status]}</h2>
      {"ref" in booking && <p><strong>{booking.ref}</strong> · {booking.date} at {booking.time} (Taipei)</p>}
      {booking.status === "pending" && <p>Wait for the shop to confirm before travelling. Check your private link for updates. We don’t send texts.</p>}
      <p>Save this link and keep it private. Anyone with it can change your visit. If you lose it, call the shop.</p>
      <div className="button-row">
        <a className="button" href={path}>Check, reschedule or cancel (中文)</a>
        <button className="button button-plain" type="button" onClick={async () => {
          try {
            await navigator.clipboard.writeText(location.origin + path);
            setFeedback("Private link copied.");
          } catch {
            setFeedback("Open the link and copy it from the address bar.");
          }
        }}>Copy private link</button>
      </div>
      <p>{feedback}</p>
    </section>
  );
}

type Props = {
  days: BookingDay[];
  serviceId: string;
  model: string;
  sending: boolean;
  onSending: (busy: boolean) => void;
  onReceived: (receipt: RequestReceipt) => void;
};

export function Appointment({ days, serviceId, model, sending, onSending, onReceived }: Props) {
  const router = useRouter();
  const token = useRef("");
  const [date, setDate] = useState("");
  const [problem, setProblem] = useState("");
  const day = days.find((d) => d.isoDate === date && d.times.length);
  const times = [...(day?.times ?? []), ...(day?.full ?? [])].sort();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending) return;
    if (model.trim().length < 2) return setProblem("Enter a scooter model or year above. Leave out the licence plate.");
    const fields = new FormData(event.currentTarget);
    onSending(true);
    setProblem("");
    try {
      // Reuse the private link key if a response is lost after the server saves the request.
      token.current ||= newBookingToken();
      const response = await fetch("/api/booking", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          ...Object.fromEntries(fields), token: token.current, serviceId, model,
          consent: fields.has("consent"),
        }),
        signal: AbortSignal.timeout(20_000),
      });
      const result: { ok?: boolean; booking?: LinkBooking; error?: string; fieldErrors?: BookingFieldErrors } = await response.json();
      if (response.ok && result.ok && result.booking) {
        onReceived({ booking: result.booking, token: token.current });
        return;
      }
      if (result.error === "slot_full" || result.fieldErrors?.date || result.fieldErrors?.time) {
        setDate("");
        setProblem("That time is no longer available. Choose a new date and time.");
        router.refresh();
      } else if (result.error === "phone_only") {
        setProblem("Online requests are closed. Please call the shop.");
        router.refresh();
      } else if (result.fieldErrors?.phone) {
        setProblem("Enter a phone number with 8 to 15 digits.");
      } else if (result.fieldErrors) {
        setProblem("Check the model, your name and the privacy agreement.");
      } else if (response.status === 429) {
        setProblem("Too many attempts. Wait a few minutes or call the shop.");
      } else {
        throw new Error("No receipt");
      }
    } catch {
      setProblem("We couldn’t verify receipt. Retry here with the same details or call us to check.");
    } finally {
      onSending(false);
    }
  }

  return (
    <details className="en-appointment">
      <summary>Request a time online</summary>
      <p>Choose a time in Taipei. The shop needs to confirm it before you visit.</p>
      <form method="post" onSubmit={submit}>
        <fieldset disabled={sending}>
          <label>Visit date
            <select required name="date" value={day?.isoDate ?? ""} onChange={(e) => setDate(e.target.value)}>
              <option value="">Choose a day</option>
              {days.map((d) => <option key={d.isoDate} value={d.isoDate} disabled={!d.times.length}>
                {d.isoDate}{!d.times.length && " · Full"}
              </option>)}
            </select>
          </label>
          <label>Visit time
            <select key={day?.isoDate} required name="time" disabled={!day} defaultValue="">
              <option value="">Choose a time</option>
              {times.map((t) => (
                <option key={t} value={t} disabled={day?.full?.includes(t)}>
                  {t}{day?.full?.includes(t) ? " · Full" : day?.left?.[t] === 1 && " · 1 left"}
                </option>
              ))}
            </select>
          </label>
          <label>Scooter brand
            <select required name="brandId" defaultValue="">
              <option value="">Choose a brand</option>
              {brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              <option value="other">Other</option>
            </select>
          </label>
          <label>Symptoms or notes (optional)
            <textarea name="note" rows={2} autoComplete="off" maxLength={LIMITS.bookingNote} />
          </label>
          <p>Leave licence plates and contact details out of the model and notes.</p>
          <label>Your name<input name="name" autoComplete="name" required maxLength={30} /></label>
          <label>Phone number<input name="phone" type="tel" autoComplete="tel" required minLength={8} maxLength={24} /></label>
          <details>
            <summary>How we use your data</summary>
            <p>{shopInfo.nameEn}, {shopInfo.addressEn}, collects your name, phone, scooter, service, visit time and notes to arrange this visit, contact you and keep your service history. We do not use these details for marketing.</p>
            <p>Only signed-in shop staff can view your personal details. Cloud servers and databases may be outside Taiwan. We keep your records until you ask us to delete them.</p>
            <p>Call {shopInfo.phone} to access, copy, add to or correct your records, stop their use or request deletion. If you prefer not to provide these details online, call to arrange your visit.</p>
          </details>
          <label className="en-agree"><input type="checkbox" name="consent" required />I have read and agree to the use of my data as described above.</label>
          <button type="submit" className="button">{sending ? "Sending…" : "Send visit request"}</button>
        </fieldset>
        {problem && <p role="alert">{problem}</p>}
      </form>
    </details>
  );
}
