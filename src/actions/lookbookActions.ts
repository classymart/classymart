"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import cloudinary from "@/lib/cloudinary";
import { supabaseAdmin } from "@/lib/supabase";
import { requireAdminAction } from "@/lib/auth/requireAdmin";

// Helper function to upload an image to Cloudinary (re-using from offerActions)
async function uploadImage(file: File): Promise<string> {
  const arrayBuffer = await file.arrayBuffer();
  const buffer = new Uint8Array(arrayBuffer);
  const uploadResult: any = await new Promise((resolve, reject) => {
    cloudinary.uploader
      .upload_stream({}, (error, result) => {
        if (error) {
          reject(error);
          return;
        }
        resolve(result);
      })
      .end(buffer);
  });
  return uploadResult.secure_url;
}

export async function updateLookbook(prevState: any, formData: FormData) {
  const auth = await requireAdminAction();
  if (!auth.ok) return { error: auth.error };

  const title = formData.get("title") as string;
  const subtitle = formData.get("subtitle") as string;
  const ctaButtonText = formData.get("ctaButtonText") as string;
  const ctaLink = formData.get("ctaLink") as string;
  const image = formData.get("backgroundImage") as File; // Assuming field name is backgroundImage
  const currentImageUrl = formData.get("currentImageUrl") as string | null;

  try {
    let imageUrl;
    if (image && image.size > 0) {
      imageUrl = await uploadImage(image);
    } else {
      imageUrl = currentImageUrl;
    }

    // The lookbook is a single-row table: "singleton" is always true and UNIQUE,
    // so upserting on it creates the row the first time and updates it afterwards.
    const { error } = await supabaseAdmin.from("lookbook").upsert(
      {
        singleton: true,
        title,
        subtitle,
        cta_button_text: ctaButtonText,
        cta_link: ctaLink,
        background_image: imageUrl || null,
      },
      { onConflict: "singleton" }
    );
    if (error) throw error;

    revalidatePath("/");
    revalidatePath("/admin/homepage/lookbook");

    return { success: true, message: "Lookbook updated successfully!" };
  } catch (error: any) {
    console.error("Lookbook save error:", error);
    return { error: error.message || "Failed to update lookbook. Please check server logs." };
  }
}
