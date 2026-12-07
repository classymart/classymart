import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth/requireAdmin";
import { getCategoryChoices, getProductBySlugRow } from "@/lib/catalog";

export const dynamic = 'force-dynamic';

export async function GET(
  request: Request,
  { params }: { params: { slug: string } }
) {
  const auth = await requireAdminApi();
  if (!auth.ok) return auth.response;

  try {
    const { slug } = params;

    const { choices: categories } = await getCategoryChoices();

    // Handle "new" product case
    if (slug === "new") {
      return NextResponse.json({ 
        success: true, 
        data: null,
        categories,
        isNew: true 
      });
    }

    // Fetch existing product
    const product = await getProductBySlugRow(slug);

    if (!product) {
      return NextResponse.json(
        { success: false, error: "Product not found" },
        { status: 404 }
      );
    }

    return NextResponse.json(
      { 
        success: true, 
        data: product,
        categories,
        isNew: false 
      },
      {
        headers: {
          'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
        },
      }
    );
  } catch (error: any) {
    console.error("API Error fetching product:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Failed to fetch product" },
      { status: 500 }
    );
  }
}
