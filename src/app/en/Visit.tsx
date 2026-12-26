"use client";
import { useState, useSyncExternalStore } from "react";
import type { BookingDay } from "@/lib/booking";
import { LIMITS } from "@/lib/check/options";
import { Appointment, Receipt, type RequestReceipt } from "./Appointment";
import { services, shopInfo } from "@/lib/data";

// Server-rendered notes are readable even if scripts fail. Never offer inert editing controls.
const subscribe = () => () => {};
const inBrowser = () => true;
const onServer = () => false;

const brakeConcern = ["Brakes feel different", "煞車手感和平常不一樣"];
const concerns = [
  ["Not sure what’s wrong", "想請師傅幫忙檢查車況"],
  ["Engine won’t start", "車子發不動"],
  ["Unusual noise", "騎車時有異音"],
  brakeConcern,
  ["Tyre or wheel problem", "輪胎或車輪有問題"],
  ["Warning light is on", "警示燈亮了"],
  ["Oil leak", "車子有漏油的情況"],
];
const tasks = [
  ...services.map((s) => [s.nameEn, s.plainName]),
  ["Vehicle scrapping", "代辦機車報廢"],
  ["Replacement subsidy enquiry", "詢問汰舊換新補助"],
];

export function Visit({
  check = false,
  service,
  brakes = false,
  days = null,
}: {
  check?: boolean;
  service?: string;
  brakes?: boolean;
  days?: BookingDay[] | null;
}) {
  const interactive = useSyncExternalStore(subscribe, inBrowser, onServer);
  const choices = check ? concerns : tasks;
  const [selected, setSelected] = useState(
    check
      ? brakes
        ? concerns.indexOf(brakeConcern)
        : 0
      : Math.max(
          0,
          services.findIndex((s) => s.id === service),
        ),
  );
  const [bike, setBike] = useState("");
  const [copied, setCopied] = useState("");
  const [preference, setPreference] = useState("");
  const [receipt, setReceipt] = useState<RequestReceipt | null>(null);
  const [sending, setSending] = useState(false);
  const available = days?.some((day) => day.times.length);
  const online = interactive && !check && available && services[selected];
  if (receipt) return <Receipt {...receipt} />;
  const note =
    "您好，" +
    (bike.trim() ? "我的車是 " + bike.trim() + "。" : "") +
    (check
      ? choices[selected][1] + (selected === 0 ? "。" : "，想請師傅看看。")
      : "我想詢問「" + choices[selected][1] + "」。") +
    (preference ? `我希望${preference}到店，請問哪一天方便？` : "請問什麼時候方便？") +
    "請先報價再施工，謝謝！";
  return (
    <section className="job-sheet enamel" aria-labelledby="visit-title">
      <h2 id="visit-title">{check ? "Show this to the mechanic" : "Your visit"}</h2>
      {!check && days && !available && <p role="status">All online times are full. Call us to ask about another day.</p>}
      <noscript>
        <p>{choices[selected][0]}. This note is ready to show. Enable JavaScript to edit it or use the copy button.</p>
      </noscript>
      <label>
        {check ? "What have you noticed?" : "What do you need?"}
        <select
          disabled={!interactive || sending}
          value={selected}
          onChange={(e) => {
            setSelected(Number(e.target.value));
            setPreference("");
            setCopied("");
          }}
        >
          {choices.map(([label], i) => (
            <option key={label} value={i}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <label>
        Scooter model and year {online ? "(required for online requests)" : "(optional)"}
        <input
          disabled={!interactive || sending}
          autoComplete="off"
          maxLength={LIMITS.bike}
          placeholder="e.g. Yamaha Cygnus, 2021"
          value={bike}
          onChange={(e) => {
            setBike(e.target.value);
            setCopied("");
          }}
        />
      </label>
      {online && days ? (
        <Appointment days={days} serviceId={online.id} model={bike} sending={sending} onSending={setSending} onReceived={setReceipt} />
      ) : !check && (
        <label>
          Preferred time (optional)
          <select disabled={!interactive} value={preference} onChange={(e) => {
            setPreference(e.target.value);
            setCopied("");
          }}>
            <option value="">Ask the shop</option>
            <option value="上午">Morning</option>
            <option value="下午">Afternoon</option>
          </select>
        </label>
      )}
      <p lang="zh-Hant" className="mechanic-note" aria-live="polite">
        {note}
      </p>
      <p>
        This note asks for a time and a quote before work begins. Copying it does not send a request or book a visit.
      </p>
      <div className="button-row">
        <button
          disabled={!interactive || sending}
          type="button"
          className="button"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(note);
              setCopied("Copied. Paste it into a private message to the shop.");
            } catch {
              setCopied("Select the Chinese text above to copy it, or show the screen in person.");
            }
          }}
        >
          Copy Chinese text
        </button>
        <a className="button button-call" href={shopInfo.telHref}>
          Call the shop
        </a>
      </div>
      <p role="status">{copied}</p>
      <a
        className="text-link"
        href="https://www.facebook.com/profile.php?id=100063734023706"
        target="_blank"
        rel="noreferrer"
      >
        Open our Facebook page ↗
      </a>
    </section>
  );
}
