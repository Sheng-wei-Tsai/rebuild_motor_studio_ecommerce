export const guides = [
  ["tianmu-exhaust-inspection", "Emissions test", "Check your registration month and call to confirm a testing time."],
  [
    "cygnus-maintenance-tianmu",
    "Yamaha Cygnus",
    "Tell us the model generation as well as the year so we can look up the correct parts.",
  ],
  [
    "duke-jetsl-commuter-care",
    "SYM Duke & JET SL",
    "Note your average weekly distance and when the drive belt was last checked.",
  ],
  ["kymco-gp-many-care", "KYMCO GP & Many", "Bring the mileage and any service receipts you have."],
  [
    "suzuki-sui-saluto-care",
    "Suzuki Sui & Saluto",
    "Confirm the exact model before ordering filters or other consumables.",
  ],
  [
    "vespa-classic-repair-taipei",
    "Classic Vespa restoration",
    "Bring photos and tell us how long the scooter has been parked.",
  ],
  [
    "tianmu-scooter-wont-start",
    "Scooter won’t start?",
    "Tell us whether the dashboard lights up and what you hear when pressing start.",
  ],
  [
    "10000km-major-service-guide",
    "10,000 km service",
    "Ask the mechanic to compare your service history with the manual before replacing parts.",
  ],
];

type Visit = {
  title: string;
  intro: string;
  question: string;
  translation: string;
  photo: "bay" | "lift" | "exhaust" | "bench" | "shelves";
};

export const visits: Record<string, Visit> = {
  "tianmu-exhaust-inspection": {
    title: "Scooter emissions test in Tianmu",
    intro:
      "Haofada tests scooter emissions in Shilin, Taipei. Coming from Zhishan or Tianmu Circle? Call to confirm testing hours before you ride over.",
    question: "請問今天可以驗機車排氣嗎？需要帶什麼文件？",
    translation: "Can I get a scooter emissions test today? What documents should I bring?",
    photo: "bay",
  },
  "tianmu-scooter-wont-start": {
    title: "Scooter won’t start in Tianmu?",
    intro:
      "Call the workshop with a nearby landmark in Shilin and your scooter model. We’ll check whether we can help on site or arrange transport. Confirm availability and cost first.",
    question: "我的機車發不動。請問能到附近幫忙或安排拖運嗎？費用怎麼算？",
    translation: "My scooter won’t start. Can you come out or arrange transport? How much would it cost?",
    photo: "bench",
  },
  "vespa-classic-repair-taipei": {
    title: "Classic Vespa restoration in Taipei",
    intro:
      "At our Tianmu workshop, we assess the engine, bodywork and finish separately. Start with the parts you want to keep, even if you only need the scooter running again.",
    question: "這台老偉士牌想保留原件，能先分開估引擎、鈑金和烤漆的費用嗎？",
    translation: "I’d like to keep the original parts. Could you quote separately for the engine, bodywork and paint?",
    photo: "exhaust",
  },
  "cygnus-maintenance-tianmu": {
    title: "Yamaha Cygnus service in Tianmu",
    intro:
      "Bringing a Cygnus to our Taipei workshop for a shudder on takeoff? A description of the ride helps the mechanic reproduce the problem before recommending parts.",
    question: "我的勁戰起步會抖，能先檢查原因再報價嗎？",
    translation: "My Cygnus shudders on takeoff. Could you check the cause and quote first?",
    photo: "lift",
  },
  "duke-jetsl-commuter-care": {
    title: "SYM Duke & JET SL service in Tianmu",
    intro:
      "For a daily commute in Shilin, bring your service history to Haofada. We can compare it with the maintenance schedule for your specific SYM model.",
    question: "這台三陽每天通勤用，哪些保養到期了？哪些可以下次做？",
    translation: "I commute on this SYM. What service is due now and what can wait?",
    photo: "shelves",
  },
  "kymco-gp-many-care": {
    title: "KYMCO GP & Many service in Tianmu",
    intro:
      "Our Shilin workshop can check the exact GP or Many model before quoting for filters or other parts. Bring a record of the last service if you have one.",
    question: "請先確認我的光陽車型和適用的濾芯，再告訴我含工資的價格。",
    translation: "Please confirm which filter fits my KYMCO and quote including labour.",
    photo: "shelves",
  },
  "suzuki-sui-saluto-care": {
    title: "Suzuki Sui & Saluto service in Tianmu",
    intro:
      "Looking for parts for a Suzuki scooter in Taipei? Contact Haofada before visiting so we can check compatibility and whether an order is needed.",
    question: "請問這台鈴木的零件有現貨嗎？如果要訂，大約要等多久？",
    translation: "Are parts for this Suzuki in stock? If we need to order, how long might it take?",
    photo: "bench",
  },
  "10000km-major-service-guide": {
    title: "10,000 km scooter service in Tianmu",
    intro:
      "Ask Haofada in Shilin for a service estimate based on the model, mileage and work already done. A used scooter may have had some of the parts replaced recently.",
    question: "機車快一萬公里了，可以對照保養紀錄，把檢查、零件和工資分開報價嗎？",
    translation:
      "My scooter is near 10,000 km. Could you check the records and quote separately for inspection, parts and labour?",
    photo: "lift",
  },
};
