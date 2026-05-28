import type { Metadata } from "next";
import { contentDecisions, shopInfo } from "@/lib/data";

export const metadata: Metadata = {
  title: "關於我們",
  description: "好發達車業品牌故事、維修理念與上線前需確認的內容。",
};

export default function AboutPage() {
  return (
    <>
      <section className="section">
        <div className="container">
          <div className="eyebrow">About · 關於我們</div>
          <h1 className="display" style={{ fontSize: "clamp(3rem, 7vw, 5rem)", margin: 0 }}>天母機車工作室</h1>
          <p className="lead">{shopInfo.founderHistory}</p>
          <div className="card" style={{ background: "var(--ink)", color: "var(--cream)", marginTop: "1rem", padding: "1.25rem" }}>
            <div className="eyebrow" style={{ color: "var(--brass)" }}>Our Promise</div>
            <h2 style={{ fontFamily: "var(--f-serif)", marginBottom: 0 }}>「{shopInfo.mottoCn}」</h2>
            <p style={{ color: "var(--brass)", fontFamily: "var(--f-display)" }}>{shopInfo.mottoEn}</p>
          </div>
        </div>
      </section>
      <section className="section" id="content-decisions" style={{ background: "var(--paper-warm)" }}>
        <div className="container">
          <div className="eyebrow">Content Cleanup</div>
          <h2 className="display" style={{ fontSize: "clamp(2.4rem, 5vw, 4rem)", marginTop: 0 }}>上線前需要你確認</h2>
          <div className="grid">
            {contentDecisions.map((decision) => (
              <article className="card" key={decision.key} style={{ padding: "1rem" }}>
                <div style={{ alignItems: "center", display: "flex", gap: "0.75rem", justifyContent: "space-between" }}>
                  <h3 style={{ margin: 0 }}>{decision.label}</h3>
                  <span className="chip" style={{ color: decision.status === "needs-confirmation" ? "var(--red)" : "var(--olive)" }}>
                    {decision.status}
                  </span>
                </div>
                <p><strong>Current:</strong> {decision.currentValue}</p>
                <p style={{ color: "var(--ink-soft)" }}>{decision.note}</p>
              </article>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
