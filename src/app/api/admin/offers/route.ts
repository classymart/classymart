import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth/requireAdmin";
import { getAllFeaturedOffers } from "@/lib/contentful";

export async function GET() {
  const auth = await requireAdminApi();
  if (!auth.ok) return auth.response;

  try {
    const offers = await getAllFeaturedOffers();
    return NextResponse.json({ success: true, data: offers });
  } catch (error: any) {
    console.error("API Error fetching offers:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Failed to fetch offers" },
      { status: 500 }
    );
  }
}
