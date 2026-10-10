export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/api-auth";

// POST - Kapalı: plan değişikliği yalnızca ödeme onayı (Stripe webhook) ile yapılır
export async function POST() {
  const { error } = await requireAuth();
  if (error) return error;

  return NextResponse.json(
    { error: "Plan değişikliği için ödeme adımını kullanın" },
    { status: 403 }
  );
}
