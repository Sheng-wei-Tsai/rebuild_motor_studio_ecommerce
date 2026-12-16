"use client";
import { useState, useEffect, useRef } from "react";
import { labelCode, minutes, required } from "@/lib/picking";
import type { Order } from "@/lib/orders";
import type { MaterialPart } from "@/types/materials";
import { PartLabel } from "./PartLabel";
import Link from "next/link";

export async function decode(source: CanvasImageSource, w: number, h: number) {
  const scale = Math.min(1, 1000 / Math.max(w, h));
  const surface = document.createElement("canvas");
  surface.width = Math.round(w * scale);
  surface.height = Math.round(h * scale);
  const context = surface.getContext("2d")!;
  context.drawImage(source, 0, 0, surface.width, surface.height);
  const pixels = context.getImageData(0, 0, surface.width, surface.height);
  const { default: jsQR } = await import("jsqr");
  return jsQR(pixels.data, pixels.width, pixels.height)?.data;
}
export function Camera({
  accept,
  close,
}: {
  accept: (code: string) => void;
  close: () => void;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  const [failed, setFailed] = useState(false);
  const onCode = useRef(accept);
  useEffect(() => {
    onCode.current = accept;
  }, [accept]);
  useEffect(() => {
    let active = true;
    let stream: MediaStream | undefined;
    let timer: number | undefined;
    const video = ref.current!;
    function stop() {
      stream?.getTracks().forEach((track) => track.stop());
      if (video.srcObject === stream) video.srcObject = null;
      window.clearTimeout(timer);
    }
    async function frame() {
      if (!active) return;
      try {
        if (video.readyState >= 2 && video.videoWidth) {
          const code = await decode(video, video.videoWidth, video.videoHeight);
          if (!active) return;
          if (code) {
            stop();
            onCode.current(code);
            return;
          }
        }
        timer = window.setTimeout(frame, 260);
      } catch {
        stop();
        if (active) setFailed(true);
      }
    }
    async function start() {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" } },
          audio: false,
        });
        if (!active) {
          stop();
          return;
        }
        video.srcObject = stream;
        await video.play();
        await frame();
      } catch {
        stop();
        if (active) setFailed(true);
      }
    }
    function hide() {
      if (document.hidden) {
        active = false;
        stop();
        setFailed(true);
      }
    }
    document.addEventListener("visibilitychange", hide);
    timer = window.setTimeout(start, 0);
    return () => {
      active = false;
      stop();
      document.removeEventListener("visibilitychange", hide);
    };
  }, []);
  return (
    <section className="camera">
      <video ref={ref} muted playsInline hidden={failed} />
      <p>
        {failed
          ? "相機無法使用或已暫停。請允許相機權限或改用圖片。"
          : "將 QR Code 對準鏡頭。影像只在裝置上辨識。"}
      </p>
      <button onClick={close}>關閉相機</button>
    </section>
  );
}
export function OrderPick({
  order,
  materials,
  busy,
  move,
}: {
  order: Order;
  materials: MaterialPart[];
  busy: boolean;
  move: (op: "pick" | "return", code: string) => void;
}) {
  const [camera, setCamera] = useState(false);
  const [reading, setReading] = useState(false);
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const rows = required(order, materials);
  const selected = rows.find((r) => labelCode(r.material.sku) === code);
  const before = order.stage === "approved";
  const short = rows.some((r) => r.qty - r.picked > r.material.stockOnHand);
  function accept(value: string) {
    setCamera(false);
    setCode("");
    setError("");
    const row = rows.find((r) => labelCode(r.material.sku) === value);
    if (!row) return setError("此標籤不在工單核准清單內，沒有扣庫。");
    if (row.picked >= row.qty) return setError("已領足，不會重複扣庫。");
    setCode(value);
  }
  async function fileScan(file: File) {
    setError("");
    setReading(true);
    setCode("");
    try {
      if (file.size > 10 * 1024 * 1024) throw Error();
      const bitmap = await createImageBitmap(file);
      try {
        const value = await decode(bitmap, bitmap.width, bitmap.height);
        if (!value) throw Error();
        accept(value);
      } finally {
        bitmap.close();
      }
    } catch {
      setError("找不到有效 QR Code，請選擇 10 MB 內的清晰標籤圖片。");
    } finally {
      setReading(false);
    }
  }
  async function sample(sku: string) {
    setReading(true);
    setCode("");
    setError("");
    try {
      const qr = await import("qrcode");
      const surface = document.createElement("canvas");
      await qr.toCanvas(surface, labelCode(sku), { width: 384 });
      const value = await decode(surface, 384, 384);
      if (!value) throw Error();
      accept(value);
    } catch {
      setError("讀取示範標籤失敗，請重試。");
    } finally {
      setReading(false);
    }
  }
  return (
    <section className="pick">
      <div className="hubbar">
        <b>{before ? "備料清單" : "工單用料"}</b>
        <Link href="/admin/materials">查看庫存 ↗</Link>
      </div>
      {before ? (
        <p>
          預估 {minutes(order.approved)} 分鐘。可先掃碼領料，開工只扣未領數量。
        </p>
      ) : (
        order.bay !== undefined && (
          <p>
            <Link href="/workshop">
              0{order.bay + 1} 號工位 ·{" "}
              {order.stage === "extra" ? "追加待確認" : "施工中"} ↗
            </Link>
          </p>
        )
      )}
      {!rows.length && <p>純工資項目，無須領料。</p>}
      {rows.map(({ material: m, qty, picked }) => (
        <div className="pickrow" key={m.id}>
          <div>
            <b>{m.nameCn}</b>
            <small>
              {m.location}　·　庫存 {m.stockOnHand}　·　已領 {picked} / {qty}
            </small>
          </div>
          {before &&
            (picked ? (
              <button
                disabled={busy || reading || camera}
                onClick={() => move("return", labelCode(m.sku))}
              >
                退回 {picked}
              </button>
            ) : (
              <button
                disabled={busy || reading || camera}
                onClick={() => sample(m.sku)}
              >
                模擬掃碼
              </button>
            ))}
          {before && (
            <details>
              <summary>材料標籤</summary>
              <PartLabel part={m} />
            </details>
          )}
        </div>
      ))}
      {before && !!rows.length && (
        <>
          {short && <p className="warning">材料不足，請先進貨再開工。</p>}
          {camera ? (
            <Camera accept={accept} close={() => setCamera(false)} />
          ) : (
            <div className="pills">
              <button
                disabled={busy || reading}
                onClick={() => {
                  setCamera(true);
                  setError("");
                  setCode("");
                }}
              >
                開啟相機掃碼
              </button>
              <label className="pickfile">
                讀取 QR 圖片
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  disabled={busy || reading}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void fileScan(file);
                    e.target.value = "";
                  }}
                />
              </label>
            </div>
          )}
          {error && <p role="alert">{error}</p>}
          {selected && selected.qty > selected.picked && (
            <div className="pickconfirm">
              <b>
                {selected.material.nameCn} × {selected.qty - selected.picked}
              </b>
              <p>
                工單 {order.id}　·　庫存 {selected.material.stockOnHand} →{" "}
                {selected.material.stockOnHand -
                  (selected.qty - selected.picked)}
              </p>
              <div className="pills">
                <button
                  className="primary"
                  disabled={
                    busy ||
                    selected.material.stockOnHand <
                      selected.qty - selected.picked
                  }
                  onClick={() => move("pick", code)}
                >
                  確認領料
                </button>
                <button disabled={busy} onClick={() => setCode("")}>
                  取消領料
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}
