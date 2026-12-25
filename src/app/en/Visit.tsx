"use client";
import { useState, useSyncExternalStore } from "react";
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
}: {
  check?: boolean;
  service?: string;
  brakes?: boolean;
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
  const note =
    "您好，" +
    (bike.trim() ? "我的車是 " + bike.trim() + "。" : "") +
    (check
      ? choices[selected][1] + (selected === 0 ? "。" : "，想請師傅看看。")
      : "我想詢問「" + choices[selected][1] + "」。") +
    "請問什麼時候方便？請先報價再施工，謝謝！";
  return (
    <section className="job-sheet enamel" aria-labelledby="visit-title">
      <h2 id="visit-title">Show this to the mechanic</h2>
      <noscript>
        <p>{choices[selected][0]}. This note is ready to show. Enable JavaScript to edit it or use the copy button.</p>
      </noscript>
      <label>
        {check ? "What have you noticed?" : "What do you need?"}
        <select
          disabled={!interactive}
          value={selected}
          onChange={(e) => {
            setSelected(Number(e.target.value));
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
        Scooter model and year (optional)
        <input
          disabled={!interactive}
          autoComplete="off"
          maxLength={60}
          placeholder="e.g. Yamaha Cygnus, 2021"
          value={bike}
          onChange={(e) => {
            setBike(e.target.value);
            setCopied("");
          }}
        />
      </label>
      <p lang="zh-Hant" className="mechanic-note" aria-live="polite">
        {note}
      </p>
      <p>
        This asks about your selection, a time to visit and a quote before work begins. Nothing is sent or booked here.
      </p>
      <div className="button-row">
        <button
          disabled={!interactive}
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
