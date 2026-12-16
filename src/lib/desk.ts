import { appointmentSlots, reserve, resetAfterOil } from "./care";
import { applyEvent, newMember, type Member } from "./demo-line";
import {
  inventory,
  manualStock,
  operate,
  type OperationState,
} from "./demo-operations";
import { insights } from "./insights";
import {
  customerAnalytics,
  maskName,
  maskPhone,
  rider,
  riderHistory,
  riderVisits,
  syntheticLedger,
} from "./ledger";
import { closed, newBook, type Order, type OrderCommand } from "./orders";
import { required } from "./picking";
import { purchase, replenishment, type Purchase } from "./replenish";
import type { Shop } from "./workshop";

// Three separate demo roles share one synthetic workspace. A role is usable
// only after an explicit login for that role, and every response is cut down
// to what that role needs.
import { roleName, type Role } from "./roles";
export { roleName, isRole, roles, type Role } from "./roles";

export type Session = OperationState & {
  member: Member;
  roles: Role[];
  purchases: Purchase[];
};

const actions: Record<Role, string[]> = {
  rider: ["bind", "unbind", "subscribe", "stop", "mileage", "check", "reserve", "cancelSlot", "orderAlerts"],
  owner: ["stock", "purchase"],
  tech: [],
};
const ops: Record<Role, OrderCommand["op"][] | string[]> = {
  rider: ["approve", "reject"],
  owner: ["create", "quote", "cancel", "deliver", "checkin", "pick", "return"],
  tech: ["begin", "pick", "return", "extra", "photo", "finish"],
};
export function allowed(role: Role, action: string, op?: string) {
  if (action === "order") return !!op && (ops[role] as string[]).includes(op);
  return actions[role].includes(action);
}
export function newSession(now: number, role: Role): Session {
  const member = newMember();
  return {
    store: inventory(),
    book: newBook(member.mileage),
    demoId: crypto.randomUUID(),
    member,
    roles: [role],
    purchases: [],
    expires: now + 3600000,
  };
}

let cache: { key: number; ledger: ReturnType<typeof syntheticLedger> } | null = null;
export function shopLedger(now: number) {
  const key = Math.floor(now / 86400000);
  if (cache?.key !== key) cache = { key, ledger: syntheticLedger(now, 120) };
  return cache.ledger;
}

function bookedOil(member: Member) {
  return member.care.filter((c) => c.slot && !c.order).length;
}

export type Body = {
  action: string;
  demoId?: unknown;
  index?: unknown;
  km?: unknown;
  slot?: unknown;
  version?: unknown;
  enable?: unknown;
  command?: OrderCommand;
  stock?: Parameters<typeof manualStock>[1];
  purchase?: Parameters<typeof purchase>[2];
};

// Check-in turns a rider's booking into a work order, or links it to the
// bike's open order so the booking and the order never double-count.
function checkIn(session: Session, shop: Shop, cmd: OrderCommand, now: number) {
  const bike = cmd.bike;
  const care = typeof bike === "number" ? session.member.care[bike] : undefined;
  if (!care || !care.slot) return "找不到這台車的預約";
  if (care.order) return "這筆預約已報到";
  const open = session.book.orders.find((o) => o.bike === bike && !closed(o));
  if (open) {
    care.order = open.id;
    open.log.push({ at: now, note: "預約報到 · 併入進行中工單 · " + care.slot });
    return "";
  }
  const problem = operate(session, shop, session.member.mileage, {
    op: "create",
    bike,
    items: [{ part: 0, qty: 1 }],
  }, now);
  if (problem) return problem;
  const order = session.book.orders[0];
  care.order = order.id;
  order.log.push({ at: now, note: "預約報到 · " + care.slot });
  return "";
}

export function act(session: Session, role: Role, body: Body, shop: Shop, now: number) {
  const { member, book } = session;
  if (body.action === "read" || body.action === "login")
    return { problem: "", message: "" };
  const op = body.command?.op;
  if (!allowed(role, body.action, typeof op === "string" ? op : undefined))
    return { problem: roleName[role] + "身分無法執行此操作", message: "", denied: true };
  const mutates = ["order", "orderAlerts", "stock", "reserve", "cancelSlot", "purchase"];
  if (mutates.includes(body.action) && body.demoId !== session.demoId)
    return { problem: "登入狀態已改變，請重新確認", message: "" };
  let problem = "";
  let message = "";
  switch (body.action) {
    case "reserve":
    case "cancelSlot":
      problem = reserve(
        member,
        body as { index: number; slot: string; version: number; action: string },
        now,
      );
      break;
    case "stock":
      problem = manualStock(session, body.stock!, now);
      break;
    case "purchase":
      problem = purchase(session.store, session.purchases, body.purchase ?? {}, now);
      break;
    case "orderAlerts":
      if (!member.linked || typeof body.enable !== "boolean") problem = "請先模擬綁定 LINE";
      else book.orderAlerts = body.enable;
      break;
    case "order": {
      const cmd = body.command!;
      if (cmd.op === ("checkin" as OrderCommand["op"])) {
        problem = checkIn(session, shop, cmd, now);
        break;
      }
      const target = session.book.orders.find((o) => o.id === cmd.id);
      problem = operate(session, shop, member.mileage, cmd, now);
      if (!problem && target) {
        const order = session.book.orders.find((o) => o.id === cmd.id)!;
        if (cmd.op === "deliver") resetAfterOil(member, order);
        if (cmd.op === "cancel")
          member.care.forEach((c) => {
            if (c.order === order.id) {
              c.order = null;
              c.slot = null;
              c.cancelled++;
              c.version++;
            }
          });
      }
      break;
    }
    default:
      message = applyEvent(
        member,
        body.action as Parameters<typeof applyEvent>[1],
        body.index as number,
        body.km as number | undefined,
      );
      if (!member.linked) {
        book.orderAlerts = false;
        book.alerts = [];
      }
  }
  return { problem, message };
}

const stripMoney = (note: string) =>
  note.replace(/[，,]?\s*NT\$ [\d,]+/g, "").replace(/ · 合計\s*$/, "").replace(/ · $/, "");

function techOrder(o: Order): Order {
  return {
    ...o,
    pending: o.stage === "extra" ? o.pending : [],
    log: o.log.map((l) => ({ at: l.at, note: stripMoney(l.note) })),
  };
}

type Opts = { stockView?: boolean; insightDays?: unknown };
const base = (s: Session) => ({ roles: s.roles, demoId: s.demoId });

export function riderView(session: Session, now: number) {
  const { member, book } = session;
  return {
    ...base(session),
    role: "rider" as const,
    member,
    book,
    slots: appointmentSlots(now),
    history: riderHistory(member, book.orders),
  };
}

export function techView(session: Session, opts: Opts = {}) {
  const { book, store } = session;
  const work = book.orders.filter((o) =>
    ["approved", "working", "extra", "ready", "done"].includes(o.stage),
  );
  const ids = new Set(work.flatMap((o) => required(o, store.materials).map((r) => r.material.id)));
  return {
    ...base(session),
    role: "tech" as const,
    book: { orders: work.map(techOrder), orderAlerts: false, alerts: [] },
    store: opts.stockView
      ? {
          materials: store.materials
            .filter((m) => ids.has(m.id))
            .map((m) => ({ ...m, costTwd: 0, retailTwd: 0, supplierName: "" })),
          movements: [],
        }
      : undefined,
  };
}

export function ownerView(session: Session, now: number, opts: Opts = {}) {
  const { member, book, store } = session;
  const ledger = shopLedger(now);
  const days = opts.insightDays === 90 ? 90 : opts.insightDays === 30 ? 30 : null;
  return {
    ...base(session),
    role: "owner" as const,
    member: { ...member, inbox: [] },
    customer: {
      name: maskName(rider.name),
      phone: maskPhone(rider.phone),
      linked: member.linked,
      reminder: member.reminder,
    },
    book: { ...book, alerts: [] },
    store: opts.stockView ? store : undefined,
    purchases: opts.stockView ? session.purchases : undefined,
    replenish: opts.stockView
      ? replenishment(store, ledger.visits, book.orders, bookedOil(member), session.purchases, now)
      : undefined,
    insights: days
      ? {
          customers: customerAnalytics(
            [...ledger.customers, rider],
            [...ledger.visits, ...riderVisits(book.orders)],
            now,
            days,
          ),
          reminders: insights(days),
        }
      : undefined,
  };
}

// Response shaped per role. Riders never see the shop ledger or stock; techs
// never see customer, LINE, booking or price data; owners see masked contact
// details and never the rider's LINE message content.
export function view(session: Session, role: Role, now: number, opts: Opts = {}) {
  if (role === "rider") return riderView(session, now);
  if (role === "tech") return techView(session, opts);
  return ownerView(session, now, opts);
}
