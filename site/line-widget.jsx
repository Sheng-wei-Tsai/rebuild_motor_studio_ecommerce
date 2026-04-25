/* LINE chatbot floating widget — Taiwanese-style customer service bot */

const { useState, useEffect, useRef } = React;

const LINE_GREEN = "#06C755";

const QUICK_REPLIES = [
  { id: "book",     icon: "📅", cn: "預約進廠",     en: "Book service" },
  { id: "price",    icon: "💰", cn: "詢問價格",     en: "Ask price" },
  { id: "used",     icon: "🏍",  cn: "看二手車",     en: "Used bikes" },
  { id: "location", icon: "📍", cn: "店家位置",     en: "Location" },
  { id: "hours",    icon: "🕐", cn: "營業時間",     en: "Hours" },
  { id: "human",    icon: "👤", cn: "真人客服",     en: "Real person" },
];

const BOT_REPLIES = {
  book:     ["好的！請問是哪一台車？需要什麼服務？", "Sure! Which bike, and what service do you need?"],
  price:    ["可以告訴我車型與服務內容，我幫您報價 🛠", "Tell me the bike model and service — I'll quote you."],
  used:     ["目前店內有 14 台二手車，要看 Vespa、SYM、YAMAHA 還是其他？", "We have 14 bikes in stock. Vespa, SYM, YAMAHA, or other?"],
  location: ["📍 台北市士林區天母東路8巷99號\n捷運芝山站步行 8 分鐘", "Tianmu E. Rd. Lane 8, No. 99, Shilin, Taipei. 8min walk from MRT Zhishan."],
  hours:    ["週一~週五 9:30–20:00\n週六 9:30–17:00\n週日公休 🧰", "Mon–Fri 9:30–20:00 · Sat 9:30–17:00 · Sun closed"],
  human:    ["小編 5 分鐘內回覆您 👋 也可以直接撥 (02) 2873-5552", "A real human will reply within 5min — or call (02) 2873-5552"],
};

const LineWidget = ({ floating = true }) => {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState([
    { from: "bot", time: "09:32", text: "歡迎光臨好發達車業！我是小發 🤖", textEn: "Welcome to Haofada! I'm Xiao-Fa, your bot assistant." },
    { from: "bot", time: "09:32", text: "請問需要什麼服務？", textEn: "How can I help today?" },
  ]);
  const [typing, setTyping] = useState(false);
  const scrollRef = useRef(null);

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [messages, typing, open]);

  const sendQuick = (q) => {
    const now = new Date();
    const time = `${String(now.getHours()).padStart(2,"0")}:${String(now.getMinutes()).padStart(2,"0")}`;
    setMessages(m => [...m, { from: "user", time, text: q.cn, textEn: q.en }]);
    setTyping(true);
    setTimeout(() => {
      setTyping(false);
      const r = BOT_REPLIES[q.id];
      setMessages(m => [...m, { from: "bot", time, text: r[0], textEn: r[1] }]);
    }, 900);
  };

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        style={{
          position: floating ? "fixed" : "absolute",
          bottom: 20, right: 20, zIndex: 100,
          width: 64, height: 64, borderRadius: "50%",
          background: LINE_GREEN, color: "#fff",
          border: "3px solid var(--cream)",
          boxShadow: "0 8px 0 var(--ink), 0 12px 24px rgba(0,0,0,0.3)",
          display: "flex", alignItems: "center", justifyContent: "center",
          fontFamily: "var(--f-display)", fontSize: 16,
          cursor: "pointer", letterSpacing: "0.05em",
          transition: "transform .15s",
        }}
        onMouseEnter={e => e.currentTarget.style.transform = "translate(-2px, -2px)"}
        onMouseLeave={e => e.currentTarget.style.transform = "translate(0, 0)"}
      >
        <svg viewBox="0 0 24 24" width="32" height="32" fill="currentColor">
          <path d="M12 3C6.48 3 2 6.62 2 11.07c0 3.99 3.62 7.34 8.5 7.97.33.07.78.22.89.5.1.26.07.66.03.92l-.14.86c-.04.25-.2 1 .87.55 1.07-.46 5.78-3.4 7.88-5.83C21.34 14.45 22 12.83 22 11.07 22 6.62 17.52 3 12 3z"/>
        </svg>
        <span style={{
          position: "absolute", top: -4, right: -4,
          width: 22, height: 22, borderRadius: "50%",
          background: "var(--red)", color: "var(--cream)",
          fontFamily: "var(--f-mono)", fontSize: 11, fontWeight: 700,
          display: "flex", alignItems: "center", justifyContent: "center",
          border: "2px solid var(--cream)"
        }}>2</span>
      </button>
    );
  }

  return (
    <div style={{
      position: floating ? "fixed" : "absolute",
      bottom: 20, right: 20, zIndex: 100,
      width: 340, height: 540,
      background: "#8DA9C0", /* LINE classic blue-gray */
      border: "1.5px solid var(--ink)",
      borderRadius: 12,
      boxShadow: "0 12px 0 var(--ink), 0 24px 48px rgba(0,0,0,0.4)",
      display: "flex", flexDirection: "column", overflow: "hidden",
      fontFamily: "var(--f-sans)"
    }}>
      {/* Header */}
      <div style={{
        background: LINE_GREEN, color: "#fff", padding: "10px 14px",
        display: "flex", alignItems: "center", gap: 10,
        borderBottom: "1.5px solid var(--ink)"
      }}>
        <div style={{
          width: 36, height: 36, borderRadius: "50%",
          background: "var(--red)", color: "var(--cream)",
          display: "flex", alignItems: "center", justifyContent: "center",
          fontFamily: "var(--f-serif)", fontWeight: 900, fontSize: 18,
          border: "2px solid #fff"
        }}>好</div>
        <div style={{ flex: 1 }}>
          <div style={{ fontWeight: 700, fontSize: 14 }}>好發達車業 · 小發</div>
          <div style={{ fontSize: 10, opacity: 0.85, display: "flex", alignItems: "center", gap: 4 }}>
            <span style={{ width: 6, height: 6, borderRadius: "50%", background: "#fff" }} />
            線上 · Online · 通常 5 分鐘內回覆
          </div>
        </div>
        <button onClick={() => setOpen(false)} style={{
          background: "transparent", border: "none", color: "#fff",
          fontSize: 22, cursor: "pointer", padding: 4
        }}>×</button>
      </div>

      {/* Messages */}
      <div ref={scrollRef} className="no-scrollbar" style={{
        flex: 1, padding: "14px 12px", overflowY: "auto",
        display: "flex", flexDirection: "column", gap: 10
      }}>
        <div style={{ textAlign: "center", fontFamily: "var(--f-mono)", fontSize: 9, letterSpacing: "0.15em", color: "rgba(20,17,14,0.5)", marginBottom: 4 }}>
          — TODAY · 2026.04.25 —
        </div>
        {messages.map((m, i) => (
          <div key={i} style={{
            display: "flex",
            justifyContent: m.from === "user" ? "flex-end" : "flex-start",
            alignItems: "flex-end", gap: 6
          }}>
            {m.from === "bot" && (
              <div style={{
                width: 28, height: 28, borderRadius: "50%",
                background: "var(--red)", color: "var(--cream)",
                display: "flex", alignItems: "center", justifyContent: "center",
                fontFamily: "var(--f-serif)", fontWeight: 900, fontSize: 14,
                border: "1.5px solid var(--cream)", flexShrink: 0
              }}>好</div>
            )}
            <div style={{
              maxWidth: "75%",
              background: m.from === "user" ? "#8FE05D" : "#fff",
              color: "var(--ink)",
              padding: "8px 12px",
              borderRadius: m.from === "user" ? "14px 14px 2px 14px" : "14px 14px 14px 2px",
              fontSize: 13, lineHeight: 1.5,
              whiteSpace: "pre-wrap"
            }}>
              <div>{m.text}</div>
              {m.textEn && <div style={{ fontSize: 10, opacity: 0.6, marginTop: 2, fontStyle: "italic" }}>{m.textEn}</div>}
            </div>
            <div style={{ fontSize: 9, color: "rgba(255,255,255,0.7)", paddingBottom: 2 }}>{m.time}</div>
          </div>
        ))}
        {typing && (
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <div style={{
              width: 28, height: 28, borderRadius: "50%", background: "var(--red)",
              color: "var(--cream)", display: "flex", alignItems: "center", justifyContent: "center",
              fontFamily: "var(--f-serif)", fontWeight: 900, fontSize: 14
            }}>好</div>
            <div style={{ background: "#fff", padding: "10px 14px", borderRadius: "14px 14px 14px 2px", display: "flex", gap: 4 }}>
              <span style={{ width: 6, height: 6, borderRadius: "50%", background: "#999", animation: "blink 1.2s infinite" }} />
              <span style={{ width: 6, height: 6, borderRadius: "50%", background: "#999", animation: "blink 1.2s 0.2s infinite" }} />
              <span style={{ width: 6, height: 6, borderRadius: "50%", background: "#999", animation: "blink 1.2s 0.4s infinite" }} />
            </div>
          </div>
        )}
      </div>

      {/* Quick replies */}
      <div style={{ padding: 10, borderTop: "1px solid rgba(20,17,14,0.2)", background: "rgba(255,255,255,0.5)" }}>
        <div style={{ fontFamily: "var(--f-mono)", fontSize: 9, letterSpacing: "0.15em", color: "var(--ink)", marginBottom: 6, opacity: 0.6 }}>
          QUICK REPLIES · 快速回覆
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 4 }}>
          {QUICK_REPLIES.map(q => (
            <button key={q.id} onClick={() => sendQuick(q)} style={{
              background: "#fff", border: "1px solid var(--ink)",
              padding: "6px 4px", fontSize: 11, cursor: "pointer",
              fontFamily: "var(--f-sans)", color: "var(--ink)",
              borderRadius: 6, fontWeight: 500
            }}>
              {q.icon} {q.cn}
            </button>
          ))}
        </div>
      </div>

      {/* Input */}
      <div style={{ padding: "10px", display: "flex", gap: 6, borderTop: "1px solid rgba(20,17,14,0.2)", background: "#fff" }}>
        <input
          placeholder="輸入訊息 · Type a message…"
          style={{
            flex: 1, border: "1px solid var(--gray-line)", borderRadius: 18,
            padding: "8px 14px", fontSize: 13, fontFamily: "var(--f-sans)",
            outline: "none"
          }}
        />
        <button style={{
          background: LINE_GREEN, color: "#fff", border: "none",
          width: 36, height: 36, borderRadius: "50%", cursor: "pointer",
          fontSize: 16, display: "flex", alignItems: "center", justifyContent: "center"
        }}>↑</button>
      </div>

      <style>{`@keyframes blink { 0%, 60%, 100% { opacity: 0.3 } 30% { opacity: 1 } }`}</style>
    </div>
  );
};

window.LineWidget = LineWidget;
