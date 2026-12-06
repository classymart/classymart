import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth/requireAdmin";
import { getAllSocialPosts } from "@/lib/contentful";

export async function GET() {
  const auth = await requireAdminApi();
  if (!auth.ok) return auth.response;

  try {
    const socialPosts = await getAllSocialPosts();
    return NextResponse.json({ success: true, data: socialPosts });
  } catch (error: any) {
    console.error("API Error fetching social posts:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Failed to fetch social posts" },
      { status: 500 }
    );
  }
}
