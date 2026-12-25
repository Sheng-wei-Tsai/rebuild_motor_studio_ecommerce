// Only fixed, public landing pages. No account, booking token or customer data in these links.
export const englishDestinations = [
  ["/en", "英文首頁"],
  ["/en/contact", "英文地址與營業時間"],
  ["/en/check", "英文報修小卡"],
  ["/en/guide/tianmu-exhaust-inspection", "英文驗排氣指南"],
  ["/en/guide/tianmu-scooter-wont-start", "英文發不動指南"],
  ["/en/guide/vespa-classic-repair-taipei", "英文偉士牌整修"],
  ["/en/trade?intent=sell", "英文離台賣車清單"],
  ["/en/used-bikes", "英文二手車"],
] as const;

export const profileDescription =
  "Haofada Motor Studio is a scooter workshop on Tianmu East Road in Shilin, Taipei. We offer maintenance, repairs, emissions testing and classic Vespa restoration. Our English website helps you describe a scooter problem and prepare a Chinese note to show the mechanic. Call to confirm a visit.";

// Portable WordPress Custom HTML block. Plain links still work when a theme strips CSS.
export function legacyBlock(baseUrl: string) {
  const base = new URL(baseUrl);
  if (!["https:", "http:"].includes(base.protocol)) throw new Error("Expected a public web address");
  const links = [
    ["/en", "Scooter repair in Tianmu"],
    ["/en/check", "Explain a problem in English"],
    ["/en/contact", "Hours &amp; directions"],
    ["/en/trade", "Buy or sell a scooter"],
  ];
  return [
    '<nav lang="en" aria-label="Haofada in English" style="background:#191c20;color:#fff;padding:18px 22px;border-left:5px solid #ce1436">',
    "  <strong>English · Haofada Motor Studio</strong>",
    ...links.map(
      ([path, name]) =>
        '  <a style="display:block;padding:12px 0;color:#fff;text-decoration:underline" href="' +
        new URL(path, base).href +
        '">' +
        name +
        " &#8594;</a>",
    ),
    "</nav>",
  ].join("\n");
}
