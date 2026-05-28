type BikeArtProps = {
  brand: string;
  color?: string;
};

export function BikeArt({ brand, color = "var(--ink)" }: BikeArtProps) {
  const isScooter = brand === "VESPA" || brand === "KYMCO";

  return (
    <svg aria-hidden="true" viewBox="0 0 320 180" width="100%" height="100%" role="img">
      <g fill={color}>
        <circle cx="64" cy="136" r={isScooter ? 28 : 31} />
        <circle cx="64" cy="136" r="14" fill="var(--paper)" />
        <circle cx="64" cy="136" r="5" />
        <circle cx="252" cy="136" r={isScooter ? 28 : 31} />
        <circle cx="252" cy="136" r="14" fill="var(--paper)" />
        <circle cx="252" cy="136" r="5" />
        {isScooter ? (
          <>
            <path d="M46,126 C36,88 54,58 94,54 L136,54 C151,54 162,61 171,76 L192,97 C203,103 218,98 230,88 L250,72 C262,64 278,69 283,81 L288,101 C288,116 276,126 260,128 L252,128 L252,136 L64,136 L64,128 L55,128 C48,128 43,134 46,126 Z" />
            <circle cx="208" cy="78" r="10" fill="var(--cream)" stroke={color} strokeWidth="2" />
            <rect x="202" y="36" width="42" height="6" rx="3" />
            <rect x="218" y="36" width="6" height="36" />
          </>
        ) : (
          <>
            <path d="M124,78 L192,78 L204,101 L200,116 L116,116 L110,98 Z" />
            <path d="M104,78 L158,70 L192,78 L190,88 L104,88 Z" />
            <rect x="126" y="111" width="58" height="34" />
            <path d="M198,128 L246,135 L246,142 L198,138 Z" />
            <path d="M252,136 L240,86 L234,88 L244,136 Z" />
            <path d="M64,136 L86,105 L92,106 L70,136 Z" />
            <path d="M230,82 L251,56 L268,56" stroke={color} strokeWidth="4" fill="none" />
            <circle cx="236" cy="85" r="9" fill="var(--cream)" stroke={color} strokeWidth="2" />
          </>
        )}
      </g>
    </svg>
  );
}
