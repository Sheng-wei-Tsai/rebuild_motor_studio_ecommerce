import { describe, expect, it } from "vitest";
import { buildBookingSlots, validateBookingRequest } from "@/lib/booking";

describe("booking flow", () => {
  it("generates future service days and skips Sundays", () => {
    const slots = buildBookingSlots(new Date("2026-04-27T09:00:00+10:00"), 8);

    expect(slots).toHaveLength(8);
    expect(slots[0]?.isoDate).toBe("2026-04-27");
    expect(slots.every((slot) => new Date(`${slot.isoDate}T00:00:00+10:00`).getDay() !== 0)).toBe(true);
  });

  it("validates the required booking fields", () => {
    const result = validateBookingRequest({
      serviceId: "maintenance",
      brandId: "sym",
      model: "野狼 125",
      date: "2026-04-28",
      time: "10:00",
      name: "Tsai",
      phone: "0912345678",
      lineId: "@example",
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.confirmationCode).toMatch(/^HFD-/);
    }
  });

  it("returns field errors for incomplete submissions", () => {
    const result = validateBookingRequest({
      serviceId: "",
      brandId: "",
      model: "",
      date: "",
      time: "",
      name: "",
      phone: "abc",
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.fieldErrors.serviceId).toBeDefined();
      expect(result.fieldErrors.phone).toBeDefined();
    }
  });
});
