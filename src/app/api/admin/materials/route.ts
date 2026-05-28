import { NextResponse } from "next/server";
import { getMaterialAdminSnapshot } from "@/lib/material-store";

export async function GET() {
  return NextResponse.json(await getMaterialAdminSnapshot());
}
