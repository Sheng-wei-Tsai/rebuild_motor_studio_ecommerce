"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { SignIn } from "@/components/admin/SignIn";
import { signOut } from "@/components/admin/api";
import "./access/access.css";

/** Who is signed in on this phone, or the sign-in button. One sign-in opens every tool. */
export function DeskStatus() {
  const [who, setWho] = useState<{ signedIn: boolean; person?: string; device?: string } | null>(null);
  const load = useCallback(async () => {
    const res = await fetch("/api/admin/session", { cache: "no-store" }).catch(() => null);
    setWho(res?.ok ? await res.json() : { signedIn: false });
  }, []);
  useEffect(() => {
    // Asks the server (external system) who is signed in.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  if (!who?.signedIn) return who ? <SignIn onSignedIn={load} /> : <p role="status">讀取中…</p>;
  return (
    <div className="desk-who">
      <span><b>{who.person}</b>　用 {who.device} 登入中</span>
      <div>
        <a href="/admin/launch">上線體檢</a>
        <Link href="/admin/access">誰能登入</Link>
        <button type="button" onClick={async () => { if (await signOut()) setWho({ signedIn: false }); }}>登出</button>
      </div>
    </div>
  );
}
