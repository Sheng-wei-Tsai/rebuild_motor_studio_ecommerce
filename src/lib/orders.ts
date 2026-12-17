export const catalog = [
  { name: "更換機油", price: 450 },
  { name: "傳動清潔", price: 600 },
  { name: "更換空氣濾芯", price: 320 },
  { name: "更換煞車皮", price: 650 },
  { name: "更換火星塞", price: 280 },
  { name: "更換輪胎", price: 1600 },
];
export const photos = [
  { src: "/cases/vespa-gts300-major-service/02.jpg", name: "保養紀錄" },
  { src: "/cases/honda-ct125-brake-fluid/02.jpg", name: "煞車檢查" },
  { src: "/cases/carburetor-maintenance/03.jpg", name: "零件檢查" },
];
export const stages = {
  quote: "等待確認",
  revise: "退回重估",
  approved: "已同意報價",
  working: "施工中",
  extra: "追加待確認",
  ready: "可取車",
  done: "已交車",
  cancelled: "已取消",
};
export type Stage = keyof typeof stages;
export type Item = { part: number; qty: number };
export type Order = {
  id: string;
  bike: number;
  km: number;
  stage: Stage;
  approved: Item[];
  pending: Item[];
  bay?: number;
  picked?: Record<string, number>;
  pictures: number[];
  log: { at: number; note: string }[];
};
export type OrderBook = {
  orders: Order[];
  orderAlerts: boolean;
  alerts: { text: string; orderId: string }[];
};
export type OrderCommand = {
  op:
    | "create"
    | "quote"
    | "approve"
    | "reject"
    | "pick"
    | "return"
    | "begin"
    | "extra"
    | "photo"
    | "finish"
    | "deliver"
    | "cancel";
  id?: string;
  version?: number;
  bike?: number;
  items?: Item[];
  photo?: number;
  code?: string;
};
export function total(items: Item[]) {
  return items.reduce(
    (sum, item) => sum + catalog[item.part].price * item.qty,
    0,
  );
}
export function money(n: number) {
  return "NT$ " + n.toLocaleString("en-US");
}
export function closed(order: Order) {
  return ["done", "cancelled"].includes(order.stage);
}
function lines(input?: Item[]) {
  if (!Array.isArray(input) || !input.length || input.length > catalog.length)
    return;
  const parts = new Set<number>();
  const result: Item[] = [];
  for (const item of input) {
    if (
      !item ||
      !Number.isInteger(item.part) ||
      !catalog[item.part] ||
      parts.has(item.part) ||
      !Number.isInteger(item.qty) ||
      item.qty < 1 ||
      item.qty > 10
    )
      return;
    parts.add(item.part);
    result.push({ part: item.part, qty: item.qty });
  }
  return result;
}
export function newBook(mileage: number[]): OrderBook {
  const book: OrderBook = { orders: [], orderAlerts: false, alerts: [] };
  changeOrder(book, mileage, {
    op: "create",
    bike: 0,
    items: [
      { part: 0, qty: 1 },
      { part: 1, qty: 1 },
    ],
  });
  return book;
}
export function changeOrder(
  book: OrderBook,
  mileage: number[],
  cmd: OrderCommand,
) {
  const invalid = "操作與目前工單不符，請重新確認";
  const items = lines(cmd.items);
  let order = book.orders.find((o) => o.id === cmd.id);
  if (cmd.op === "create") {
    const bike = cmd.bike;
    if (
      typeof bike !== "number" ||
      !Number.isInteger(bike) ||
      mileage[bike] === undefined ||
      !items
    )
      return "請選擇車輛與有效工項";
    if (book.orders.length >= 30) return "示範工單額度已滿";
    if (book.orders.some((o) => !closed(o) && o.bike === bike))
      return "此車已有進行中的工單";
    order = {
      id: "HFD-" + String(1001 + book.orders.length),
      bike,
      km: mileage[bike],
      stage: "quote",
      approved: [],
      pending: items,
      pictures: [],
      log: [],
    };
    book.orders.unshift(order);
  } else if (!order || closed(order) || cmd.version !== order.log.length)
    return invalid;
  if (!order) return invalid;
  const current = order;
  function log(stage: Stage, note: string, alert?: string) {
    current.stage = stage;
    current.log.push({ at: Date.now(), note });
    if (alert && book.orderAlerts)
      book.alerts.unshift({ text: alert, orderId: current.id });
    return "";
  }
  if (
    order.log.length >= 60 &&
    !["finish", "approve", "reject", "cancel", "begin", "deliver"].includes(
      cmd.op,
    )
  )
    return "已達示範操作上限";
  const quoteText = (list: Item[]) =>
    list.map((i) => catalog[i.part].name + " × " + i.qty).join("、") +
    "，" +
    money(total(list));
  switch (cmd.op) {
    case "create":
    case "quote":
      if ((cmd.op === "quote" && order.stage !== "revise") || !items)
        return invalid;
      order.pending = items;
      return log(
        "quote",
        "店主報價 · " + quoteText(items),
        "有一份維修報價待確認，請查看我的工單。",
      );
    case "approve":
      if (!["quote", "extra"].includes(order.stage)) return invalid;
      for (const line of order.pending) {
        const existing = order.approved.find((a) => a.part === line.part);
        if (existing) existing.qty += line.qty;
        else order.approved.push(line);
      }
      order.pending = [];
      return log(
        order.stage === "extra" ? "working" : "approved",
        "車主同意" +
          (order.stage === "extra" ? "追加" : "報價") +
          " · 合計 " +
          money(total(order.approved)),
      );
    case "reject":
      if (order.stage === "quote") return log("revise", "車主要求重新估價");
      if (order.stage !== "extra") return invalid;
      order.pending = [];
      return log("working", "車主拒絕追加，依原報價施工");
    case "cancel":
      if (!["quote", "revise", "approved"].includes(order.stage))
        return invalid;
      order.pending = [];
      return log("cancelled", "店主取消工單", "維修工單已取消。");
    case "begin":
      if (order.stage !== "approved") return invalid;
      return log(
        "working",
        "開始施工",
        "愛車已開始施工，進度可在我的工單查看。",
      );
    case "extra":
      if (order.stage !== "working" || !items) return invalid;
      order.pending = items;
      return log(
        "extra",
        "提出追加 · " + quoteText(items),
        "有追加項目待確認，尚未施工。",
      );
    case "photo":
      if (
        order.stage !== "working" ||
        typeof cmd.photo !== "number" ||
        !Number.isInteger(cmd.photo) ||
        !photos[cmd.photo] ||
        order.pictures.includes(cmd.photo)
      )
        return invalid;
      order.pictures.push(cmd.photo);
      return log("working", "附上示意照片 · " + photos[cmd.photo].name);
    case "finish":
      if (order.stage !== "working") return invalid;
      return log("ready", "完工，等待取車", "愛車已完工，請聯絡門市取車。");
    case "deliver":
      if (order.stage !== "ready") return invalid;
      return log("done", "已交車 · " + money(total(order.approved)));
    default:
      return invalid;
  }
}
