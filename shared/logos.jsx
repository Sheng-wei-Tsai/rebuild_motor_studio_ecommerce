/* Logo components — ORIGINAL preserved + new variants */

/* The actual original logo — shield badge from haofada2017.com */
const LogoOriginal = ({ height = 56 }) => (
  <img
    src="shared/original-logo.png"
    alt="好發達車業 HAOFADA MOTOR STUDIO"
    style={{ height, display: "block", imageRendering: "auto" }}
  />
);

/* Original lockup horizontally with text */
const LogoWordmark = ({ height = 40, color = "var(--ink)" }) => (
  <div style={{ display: "inline-flex", alignItems: "center", gap: height * 0.3, color, lineHeight: 1 }}>
    <LogoOriginal height={height * 1.2} />
    <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
      <div style={{ fontFamily: "var(--f-serif)", fontWeight: 900, fontSize: height * 0.55, letterSpacing: "0.05em" }}>
        好發達車業
      </div>
      <div style={{ fontFamily: "var(--f-condensed)", fontSize: height * 0.22, letterSpacing: "0.25em", color }}>
        HAOFADA · MOTOR STUDIO
      </div>
    </div>
  </div>
);

/* Original logo as a chop-style accent (use in red sections) */
const LogoChop = ({ size = 80 }) => (
  <div style={{ display: "inline-block", padding: 6, background: "var(--cream)", border: "2px solid var(--red)" }}>
    <LogoOriginal height={size * 0.9} />
  </div>
);

/* Circular workshop badge — alternate mark */
const LogoBadge = ({ size = 120, color = "var(--ink)", bg = "var(--cream)" }) => (
  <svg viewBox="0 0 200 200" width={size} height={size} style={{ display: "block" }}>
    <circle cx="100" cy="100" r="96" fill={bg} stroke={color} strokeWidth="2" />
    <circle cx="100" cy="100" r="89" fill="none" stroke={color} strokeWidth="0.8" />
    <circle cx="100" cy="100" r="72" fill="none" stroke={color} strokeWidth="0.6" />
    <defs>
      <path id="topArc" d="M 22,100 A 78,78 0 0 1 178,100" />
      <path id="botArc" d="M 28,108 A 72,72 0 0 0 172,108" />
    </defs>
    <text fill={color} fontFamily="var(--f-condensed)" fontSize="13" letterSpacing="4" fontWeight="700">
      <textPath href="#topArc" startOffset="50%" textAnchor="middle">HAOFADA · MOTOR STUDIO</textPath>
    </text>
    <text fill={color} fontFamily="var(--f-mono)" fontSize="9" letterSpacing="6">
      <textPath href="#botArc" startOffset="50%" textAnchor="middle">TIANMU · TAIPEI · TAIWAN</textPath>
    </text>
    <g>
      <rect x="62" y="60" width="76" height="76" fill="none" stroke={color} strokeWidth="1.5" />
      <text x="100" y="116" textAnchor="middle" fontFamily="var(--f-serif)" fontWeight="900" fontSize="62" fill={color}>好</text>
    </g>
    <g fill={color}>
      <polygon points="14,100 18,96 22,100 18,104" />
      <polygon points="178,100 182,96 186,100 182,104" />
    </g>
  </svg>
);

const VespaSilhouette = ({ width = 240, color = "var(--ink)" }) => (
  <svg viewBox="0 0 300 180" width={width} style={{ display: "block" }}>
    <g fill={color}>
      <circle cx="60" cy="140" r="28" /><circle cx="60" cy="140" r="14" fill="var(--paper)" /><circle cx="60" cy="140" r="6" />
      <circle cx="240" cy="140" r="28" /><circle cx="240" cy="140" r="14" fill="var(--paper)" /><circle cx="240" cy="140" r="6" />
      <path d="M40,130 C30,90 50,60 90,55 L130,55 C145,55 155,60 165,75 L185,95 C195,100 210,98 220,90 L240,75 C250,68 265,70 270,80 L275,100 C275,115 265,125 250,128 L240,128 L240,140 L60,140 L60,128 L52,128 C45,128 40,135 40,130 Z" />
      <circle cx="200" cy="78" r="10" fill="var(--cream)" stroke={color} strokeWidth="2" />
      <rect x="195" y="35" width="40" height="6" rx="3" /><rect x="210" y="35" width="6" height="35" />
      <path d="M100,55 C95,40 110,30 130,32 L155,32 C170,32 175,42 170,52" fill={color} />
    </g>
  </svg>
);

Object.assign(window, { LogoOriginal, LogoChop, LogoBadge, LogoWordmark, VespaSilhouette });
