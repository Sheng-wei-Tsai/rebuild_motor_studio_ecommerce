import { NextResponse } from "next/server";
import { recordMaterialSaleInStore } from "@/lib/material-store";
import type { MaterialSaleInput } from "@/types/materials";

export async function POST(request: Request) {
  const body = await request.json() as MaterialSaleInput;
  const result = await recordMaterialSaleInStore({
    materialId: String(body.materialId ?? ""),
    quantity: Number(body.quantity),
    unitPriceTwd: body.unitPriceTwd ? Number(body.unitPriceTwd) : undefined,
    serviceOrderId: body.serviceOrderId,
    note: body.note,
  });

  if (!result.ok) {
    return NextResponse.json({ ok: false, error: result.error }, { status: 400 });
  }

  return NextResponse.json({ ok: true, movement: result.movement, lowStockAlerts: result.lowStockAlerts });
}
