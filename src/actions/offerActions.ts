"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { supabaseAdmin } from "@/lib/supabase";
import { requireAdminAction } from "@/lib/auth/requireAdmin";
import { uploadImage } from "@/lib/imageServer"; // validates type, size and signature first

export async function createOrUpdateOffer(prevState: any, formData: FormData) {
  const auth = await requireAdminAction();
  if (!auth.ok) return { error: auth.error };

  const offerId = formData.get("offerId") as string | null;

  const data = {
    title: formData.get("title") as string,
    ctaButtonText: formData.get("ctaButtonText") as string,
    ctaLink: formData.get("ctaLink") as string,
  };

  // Server-side validation
  if (!data.title || !data.ctaButtonText || !data.ctaLink) {
    return { error: "Title, Button Text, and Link are required fields." };
  }

  const imageFile = formData.get("image") as File;
  const currentImageUrl = formData.get("currentImageUrl") as string;
  let imageUrl = currentImageUrl;

  try {
    if (imageFile && imageFile.size > 0) {
      imageUrl = await uploadImage(imageFile);
    }

    const row = {
      title: data.title,
      cta_button_text: data.ctaButtonText,
      cta_link: data.ctaLink,
      image: imageUrl,
    };

    if (offerId) {
      const { error } = await supabaseAdmin.from("featured_offers").update(row).eq("id", offerId);
      if (error) throw error;
    } else {
      const { error } = await supabaseAdmin.from("featured_offers").insert(row);
      if (error) throw error;
    }

    revalidatePath("/");
    revalidatePath("/admin/homepage/offers");

    return { success: true, message: "Offer saved successfully!" };
  } catch (error: any) {
    console.error("Offer save error:", error);
    return { error: error.message || "Failed to save offer. Please check server logs." };
  }
}

export async function deleteOffer(prevState: any, formData: FormData) {
  const auth = await requireAdminAction();
  if (!auth.ok) return { error: auth.error };

  const offerId = formData.get("offerId") as string;

  try {
    const { error } = await supabaseAdmin.from("featured_offers").delete().eq("id", offerId);
    if (error) throw error;

    // Revalidate paths after successful deletion
    revalidatePath("/");
    revalidatePath("/admin/homepage/offers");

    return { success: true, message: "Offer deleted successfully!" };
  } catch (error: any) {
    console.error("Delete Offer Error:", error);
    return { error: error.message || "Failed to delete offer." };
  }
}