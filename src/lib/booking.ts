import { brands, services, serviceTimes } from "@/lib/data";

export type BookingRequest = {
  serviceId: string;
  brandId: string;
  model: string;
  date: string;
  time: string;
  name: string;
  phone: string;
  lineId?: string;
};

export type BookingSlot = {
  isoDate: string;
  label: string;
};

export type BookingValidationResult =
  | { ok: true; value: BookingRequest & { confirmationCode: string } }
  | { ok: false; fieldErrors: Partial<Record<keyof BookingRequest, string>> };

const weekdays = ["日", "一", "二", "三", "四", "五", "六"];

const dateInTaipei = (date: Date) => {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Taipei",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const [year, month, day] = formatter.format(date).split("-").map(Number);
  return { year, month, day };
};

const pad = (value: number) => String(value).padStart(2, "0");

export function buildBookingSlots(startDate = new Date(), count = 8): BookingSlot[] {
  const start = dateInTaipei(startDate);
  const cursor = new Date(Date.UTC(start.year, start.month - 1, start.day, 12));
  const slots: BookingSlot[] = [];

  while (slots.length < count) {
    const day = cursor.getUTCDay();
    if (day !== 0) {
      const month = cursor.getUTCMonth() + 1;
      const date = cursor.getUTCDate();
      const isoDate = `${cursor.getUTCFullYear()}-${pad(month)}-${pad(date)}`;
      slots.push({
        isoDate,
        label: `${pad(month)}/${pad(date)} ${weekdays[day]}`,
      });
    }
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }

  return slots;
}

export function validateBookingRequest(input: BookingRequest): BookingValidationResult {
  const fieldErrors: Partial<Record<keyof BookingRequest, string>> = {};
  const trimmed: BookingRequest = {
    serviceId: input.serviceId.trim(),
    brandId: input.brandId.trim(),
    model: input.model.trim(),
    date: input.date.trim(),
    time: input.time.trim(),
    name: input.name.trim(),
    phone: input.phone.trim(),
    lineId: input.lineId?.trim(),
  };

  if (!services.some((service) => service.id === trimmed.serviceId)) {
    fieldErrors.serviceId = "請選擇服務項目";
  }
  if (!brands.some((brand) => brand.id === trimmed.brandId)) {
    fieldErrors.brandId = "請選擇車輛品牌";
  }
  if (trimmed.model.length < 2) {
    fieldErrors.model = "請填寫車型或年份";
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed.date)) {
    fieldErrors.date = "請選擇日期";
  }
  if (!serviceTimes.includes(trimmed.time)) {
    fieldErrors.time = "請選擇時段";
  }
  if (trimmed.name.length < 2) {
    fieldErrors.name = "請填寫姓名";
  }
  if (!/^[0-9+\-\s()]{8,20}$/.test(trimmed.phone)) {
    fieldErrors.phone = "請填寫有效電話";
  }

  if (Object.keys(fieldErrors).length > 0) {
    return { ok: false, fieldErrors };
  }

  const compactDate = trimmed.date.replaceAll("-", "");
  const checksum = Array.from(`${trimmed.serviceId}${trimmed.phone}`).reduce(
    (sum, char) => sum + char.charCodeAt(0),
    0,
  );

  return {
    ok: true,
    value: {
      ...trimmed,
      confirmationCode: `HFD-${compactDate}-${String(checksum % 10000).padStart(4, "0")}`,
    },
  };
}
