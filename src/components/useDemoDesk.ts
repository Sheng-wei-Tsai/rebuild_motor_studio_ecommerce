"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Member } from "@/lib/demo-line";
import type { OrderBook, OrderCommand } from "@/lib/orders";

type Desk = { member: Member; book: OrderBook; demoId: string };
type RequestBody = {
  action: "login" | "read" | "bind" | "unbind" | "orderAlerts" | "order";
  enable?: boolean;
  command?: OrderCommand;
};
export function useDemoDesk() {
  const [data, setData] = useState<Desk | null>(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const lock = useRef(false);
  const seq = useRef(0);
  const run = useCallback(async (body: RequestBody, demoId?: string) => {
    if (lock.current) return false;
    const read = body.action === "read";
    const stamp = ++seq.current;
    if (!read) {
      lock.current = true;
      setBusy(true);
      setError("");
    }
    try {
      const response = await fetch("/api/demo/line", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...body, demoId, index: 0 }),
      });
      const result = await response.json();
      if (stamp !== seq.current) return false;
      setData(result.member ? result : null);
      if (!response.ok) throw Error(result.problem || "無法更新，請重試");
      if (!read && !result.member) throw Error("模擬帳號已過期，請重新登入");
      if (read) setError((e) => (e === "連線失敗，請稍後重試" ? "" : e));
      return true;
    } catch (e) {
      if (stamp === seq.current)
        setError(
          e instanceof Error && !(e instanceof TypeError)
            ? e.message
            : "連線失敗，請稍後重試",
        );
      return false;
    } finally {
      if (!read) lock.current = false;
      if (stamp === seq.current) setBusy(false);
    }
  }, []);
  useEffect(() => {
    const sequence = seq;
    const refresh = () => {
      void run({ action: "read" });
    };
    refresh();
    const id = setInterval(refresh, 4000);
    window.addEventListener("focus", refresh);
    return () => {
      sequence.current++;
      clearInterval(id);
      window.removeEventListener("focus", refresh);
    };
  }, [run]);
  return {
    data,
    busy,
    error,
    send: (body: RequestBody) => run(body, data?.demoId),
  };
}
