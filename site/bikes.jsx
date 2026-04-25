/* Reusable bike illustrations for different brand silhouettes */

/* Generic vintage scooter (Vespa-style) */
const ScooterSVG = ({ width = 240, color = "var(--ink)", bg = "transparent" }) => (
  <svg viewBox="0 0 300 180" width={width} style={{ display: "block", background: bg }}>
    <g fill={color}>
      <circle cx="60" cy="140" r="28" />
      <circle cx="60" cy="140" r="14" fill="var(--paper)" />
      <circle cx="60" cy="140" r="6" />
      <circle cx="240" cy="140" r="28" />
      <circle cx="240" cy="140" r="14" fill="var(--paper)" />
      <circle cx="240" cy="140" r="6" />
      <path d="M40,130 C30,90 50,60 90,55 L130,55 C145,55 155,60 165,75 L185,95 C195,100 210,98 220,90 L240,75 C250,68 265,70 270,80 L275,100 C275,115 265,125 250,128 L240,128 L240,140 L60,140 L60,128 L52,128 C45,128 40,135 40,130 Z" />
      <circle cx="200" cy="78" r="10" fill="var(--cream)" stroke={color} strokeWidth="2" />
      <rect x="195" y="35" width="40" height="6" rx="3" />
      <rect x="210" y="35" width="6" height="35" />
      <path d="M100,55 C95,40 110,30 130,32 L155,32 C170,32 175,42 170,52" fill={color} />
    </g>
  </svg>
);

/* Standard motorcycle (CG125-ish) */
const MotorcycleSVG = ({ width = 240, color = "var(--ink)" }) => (
  <svg viewBox="0 0 300 180" width={width} style={{ display: "block" }}>
    <g fill={color}>
      <circle cx="55" cy="140" r="30" />
      <circle cx="55" cy="140" r="14" fill="var(--paper)" />
      <circle cx="55" cy="140" r="5" />
      <g stroke={color} strokeWidth="1.2">
        {[0,30,60,90,120,150].map(a => (
          <line key={a} x1="55" y1="140" x2={55 + 14*Math.cos(a*Math.PI/180)} y2={140 + 14*Math.sin(a*Math.PI/180)} />
        ))}
      </g>
      <circle cx="245" cy="140" r="30" />
      <circle cx="245" cy="140" r="14" fill="var(--paper)" />
      <circle cx="245" cy="140" r="5" />
      {/* tank */}
      <path d="M120,80 L185,80 L195,100 L195,115 L115,115 L110,100 Z" />
      {/* seat */}
      <path d="M105,80 L155,72 L185,80 L185,90 L105,90 Z" />
      {/* engine block */}
      <rect x="125" y="110" width="55" height="35" />
      <rect x="115" y="115" width="10" height="15" />
      <rect x="180" y="115" width="12" height="20" />
      {/* exhaust */}
      <path d="M195,128 L240,135 L240,142 L195,138 Z" />
      {/* fork */}
      <path d="M245,140 L235,90 L228,88 L238,138 Z" />
      <path d="M55,140 L75,108 L80,108 L62,140 Z" />
      {/* handlebar */}
      <path d="M225,80 L245,55 L260,55" stroke={color} strokeWidth="4" fill="none" />
      <rect x="252" y="50" width="14" height="6" />
      {/* headlight */}
      <circle cx="232" cy="85" r="9" fill="var(--cream)" stroke={color} strokeWidth="2" />
    </g>
  </svg>
);

/* Off-road / DT-style */
const DirtBikeSVG = ({ width = 240, color = "var(--ink)" }) => (
  <svg viewBox="0 0 300 180" width={width} style={{ display: "block" }}>
    <g fill={color}>
      <circle cx="55" cy="140" r="32" />
      <circle cx="55" cy="140" r="14" fill="var(--paper)" />
      <circle cx="55" cy="140" r="5" />
      <circle cx="245" cy="140" r="32" />
      <circle cx="245" cy="140" r="14" fill="var(--paper)" />
      <circle cx="245" cy="140" r="5" />
      {/* tank — taller, knobbier */}
      <path d="M115,70 L180,70 L195,95 L195,105 L110,105 L105,90 Z" />
      <path d="M100,75 L165,65 L195,75 L195,82 L100,82 Z" />
      {/* engine */}
      <rect x="125" y="100" width="55" height="32" />
      {/* fender front high */}
      <path d="M210,70 L260,55 L275,60 L225,78 Z" />
      {/* fender rear */}
      <path d="M75,72 L25,60 L20,68 L70,80 Z" />
      {/* exhaust up */}
      <path d="M180,90 L220,55 L228,58 L188,98 Z" />
      <path d="M220,55 L235,40 L242,42 L228,57 Z" />
      {/* fork */}
      <path d="M245,140 L235,80 L240,80 L250,140 Z" />
      <path d="M55,140 L80,98 L85,100 L60,140 Z" />
    </g>
  </svg>
);

window.BikeIllustration = ({ brand, width, color }) => {
  if (brand === "VESPA") return <ScooterSVG width={width} color={color} />;
  if (brand === "YAMAHA" || brand === "SYM") return <MotorcycleSVG width={width} color={color} />;
  if (brand === "HONDA" || brand === "SUZUKI") return <MotorcycleSVG width={width} color={color} />;
  if (brand === "KYMCO") return <ScooterSVG width={width} color={color} />;
  return <MotorcycleSVG width={width} color={color} />;
};
window.ScooterSVG = ScooterSVG;
window.MotorcycleSVG = MotorcycleSVG;
window.DirtBikeSVG = DirtBikeSVG;
