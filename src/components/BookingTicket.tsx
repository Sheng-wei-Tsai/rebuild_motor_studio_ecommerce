"use client";

import { useState } from "react";
import { STATUS_LABELS, slotLabel } from "@/lib/booking";
import type { LinkBooking } from "@/lib/booking/http";
import { shopInfo } from "@/lib/data";

type Shown = Exclude<LinkBooking, { status: "cancelled" }>;

/**
 * Draws the customer's ticket on their own device. It holds what the private link
 * shows and nothing more. The link itself is left out: a picture is passed on easily,
 * and whoever has the link can change the booking.
 */
async function draw(b: Shown): Promise<Blob | null> {
  const css = getComputedStyle(document.documentElement);
  const color = (name: string) => css.getPropertyValue(name).trim();
  const head = getComputedStyle(document.querySelector("h1") ?? document.body).fontFamily;
  const body = getComputedStyle(document.body).fontFamily;
  await document.fonts.ready;

  const canvas = Object.assign(document.createElement("canvas"), { width: 1080, height: 1350 });
  const c = canvas.getContext("2d");
  if (!c) return null;
  const text = (value: string, y: number, size: number, fill: string, font = body, weight = 400) => {
    c.fillStyle = fill;
    c.font = `${weight} ${size}px ${font}`;
    // Long names shrink rather than run off the ticket.
    c.fillText(value, 80, y, 920);
  };
  const ink = color("--ink") || "#17181a";
  const sign = color("--sign") || "#c8173a";
  const chalk = color("--chalk") || "#fbfaf6";
  c.fillStyle = chalk;
  c.fillRect(0, 0, 1080, 1350);
  c.fillStyle = sign;
  c.fillRect(0, 0, 1080, 250);
  c.fillStyle = ink;
  c.fillRect(0, 250, 1080, 14);
  text(shopInfo.nameCn, 125, 84, chalk, head);
  text("預約單", 205, 48, chalk, body, 700);
  text(`${b.date.slice(0, 4)}　編號 ${b.ref}`, 360, 44, ink, body, 700);
  text(slotLabel(b.date, b.time), 520, 128, ink, head);
  text(b.service, 660, 62, ink, body, 700);
  text(b.brand, 740, 48, ink);
  c.fillStyle = ink;
  c.fillRect(80, 800, 920, 4);
  text(STATUS_LABELS[b.status], 890, 56, sign, body, 700);
  text("這是存下當時的狀態。最新狀態請看專屬連結，", 955, 38, ink);
  text("或報上編號打電話問。", 1010, 38, ink);
  c.fillStyle = ink;
  c.fillRect(80, 1070, 920, 4);
  text(shopInfo.phone, 1180, 84, ink, head);
  text(shopInfo.addressCn, 1255, 38, ink);
  return new Promise((done) => canvas.toBlob(done, "image/png"));
}

export function SaveTicket({ booking }: { booking: Shown }) {
  const [message, setMessage] = useState("");
  async function save() {
    const blob = await draw(booking).catch(() => null);
    if (!blob) return setMessage("這支手機存不了，請截圖保留。");
    const file = new File([blob], `${booking.ref}.png`, { type: "image/png" });
    // On a phone the share sheet is the way into the photo album.
    if (matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [file] })) {
      const outcome = await navigator.share({ files: [file] }).then(() => "", (e: Error) => e.name);
      if (outcome === "" || outcome === "AbortError") return;
    }
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = file.name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
    setMessage("已存下預約單");
  }
  return <>
    <button className="button button-plain" type="button" onClick={save}>存下預約單</button>
    <span aria-live="polite">{message}</span>
  </>;
}
