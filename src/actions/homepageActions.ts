"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import cloudinary from "@/lib/cloudinary";
import { supabaseAdmin } from "@/lib/supabase";
import { requireAdminAction } from "@/lib/auth/requireAdmin";

// Helper function to upload an image to Cloudinary
async function uploadImage(file: File): Promise<string> {
  const arrayBuffer = await file.arrayBuffer();
  const buffer = new Uint8Array(arrayBuffer);
  const uploadResult: any = await new Promise((resolve, reject) => {
    cloudinary.uploader.upload_stream({}, (error, result) => {
      if (error) {
        reject(error);
        return;
      }
      resolve(result);
    }).end(buffer);
  });
  return uploadResult.secure_url;
}

export async function createOrUpdateSocialPost(prevState: any, formData: FormData) {
  const auth = await requireAdminAction();
  if (!auth.ok) return { error: auth.error };

  const postId = formData.get("postId") as string | null;

  const data = {
    postLink: formData.get("postLink") as string,
  };

  // Server-side validation
  if (!data.postLink) {
    return { error: "Post Link is a required field." };
  }

  const imageFile = formData.get("image") as File;
  const currentImageUrl = formData.get("currentImageUrl") as string;
  let imageUrl = currentImageUrl;

  try {
    if (imageFile && imageFile.size > 0) {
      imageUrl = await uploadImage(imageFile);
    }

    if (!imageUrl) {
      return { error: "Image is required. Please upload an image." };
    }

    const row = { image: imageUrl, post_link: data.postLink };

    if (postId) {
      const { error } = await supabaseAdmin.from("social_posts").update(row).eq("id", postId);
      if (error) throw error;
    } else {
      const { error } = await supabaseAdmin.from("social_posts").insert(row);
      if (error) throw error;
    }

    revalidatePath("/");
    revalidatePath("/admin/homepage/social");

    return { success: true, message: "Social post saved successfully!" };
  } catch (error: any) {
    console.error("Social post save error:", error);
    return { error: error.message || "Failed to save social post. Please check server logs." };
  }
}

export async function deleteSocialPost(prevState: any, formData: FormData) {
  const auth = await requireAdminAction();
  if (!auth.ok) return { error: auth.error };

  const postId = formData.get("postId") as string;

  try {
    const { error } = await supabaseAdmin.from("social_posts").delete().eq("id", postId);
    if (error) throw error;

    // Revalidate paths after successful deletion
    revalidatePath("/");
    revalidatePath("/admin/homepage/social");

    return { success: true, message: "Social post deleted successfully!" };
  } catch (error: any) {
    console.error("Delete Social Post Error:", error);
    return { error: error.message || "Failed to delete social post." };
  }
}
