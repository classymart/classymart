"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import cloudinary from "@/lib/cloudinary"; // Assuming image uploads are involved
import { supabaseAdmin } from "@/lib/supabase";
import { requireAdminAction } from "@/lib/auth/requireAdmin";

// Interface for upload result with publicId for rollback capability
interface UploadResult {
  url: string;
  publicId: string;
}

// Helper function to upload an image to Cloudinary and return both URL and publicId
async function uploadImageWithId(file: File): Promise<UploadResult> {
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
  return { url: uploadResult.secure_url, publicId: uploadResult.public_id };
}

// Extract publicId from Cloudinary URL
// URL format: https://res.cloudinary.com/xxx/image/upload/v123/folder/abc123.jpg
function extractPublicId(url: string): string | null {
  if (!url || !url.includes('cloudinary.com')) return null;
  const match = url.match(/\/upload\/(?:v\d+\/)?(.+?)(?:\.[^.]+)?$/);
  return match ? match[1] : null;
}

// Delete images from Cloudinary by publicIds
async function deleteCloudinaryImages(publicIds: string[]): Promise<void> {
  for (const publicId of publicIds) {
    try {
      await cloudinary.uploader.destroy(publicId);
    } catch (error) {
      console.error(`Failed to delete Cloudinary image ${publicId}:`, error);
    }
  }
}

export async function createOrUpdateProduct(prevState: any, formData: FormData) {
  const auth = await requireAdminAction();
  if (!auth.ok) return { error: auth.error };

  const productId = formData.get("productId") as string | null;
  const name = formData.get("name") as string;

  // Server-side validation
  if (!name) {
    return { error: "Product name is required." };
  }

  // The slug is generated ONLY on create. Edits keep the stored slug so
  // product URLs never change. Leading/trailing hyphens are trimmed.
  const generatedSlug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  if (!productId && !generatedSlug) {
    return { error: "Product name must contain at least one letter or number." };
  }

  const data = {
    price: parseInt(formData.get('price') as string || '0', 10),
    originalPrice: parseInt(formData.get('originalPrice') as string || '0', 10),
    stock: parseInt(formData.get('stock') as string || '0', 10),
    rating: parseFloat(formData.get("rating") as string || '0'),
    reviewCount: parseInt(formData.get("reviewCount") as string || '0', 10),
  };

  if (!Number.isInteger(data.price) || data.price < 0) {
    return { error: "Price must be a non-negative whole number." };
  }
  if (!Number.isInteger(data.stock) || data.stock < 0) {
    return { error: "Stock must be a non-negative whole number." };
  }

  const category = formData.get("category") as string;
  const subcategory = formData.get("subcategory") as string;
  const sizes = ((formData.get("sizes") as string) || "").split(',').map(s => s.trim()).filter(Boolean);
  const shortDescription = formData.get("shortDescription") as string;
  const longDescription = formData.get("longDescription") as string;
  const sizingAndFit = formData.get("sizingAndFit") as string;
  const materialsAndCare = formData.get("materialsAndCare") as string;
  const isFeatured = formData.get("isFeatured") === "on"; // Checkbox value
  const displayOnHomepage = formData.get("displayOnHomepage") === "on"; // Checkbox value

  // Parse color swatches JSON
  const colorSwatchesJSON = formData.get("colorSwatches") as string;
  let colorSwatches: Array<{ name: string; hex: string }> = [];
  try {
    const parsed = colorSwatchesJSON ? JSON.parse(colorSwatchesJSON) : [];
    if (Array.isArray(parsed)) colorSwatches = parsed;
  } catch {
    return { error: "Color swatches are invalid." };
  }
  // Colors are derived from the swatch names so the collection color filter works.
  const colors = colorSwatches
    .map((c) => (typeof c?.name === "string" ? c.name.trim() : ""))
    .filter(Boolean);

  const mainImageFile = formData.get("mainImage") as File;
  const currentMainImageUrl = formData.get("currentMainImageUrl") as string | null;
  const galleryImageFiles = formData.getAll("galleryImages") as File[];
  let currentGalleryImageUrls: string[] = [];
  try {
    const parsed = JSON.parse((formData.get("currentGalleryImageUrls") as string) || "[]");
    if (Array.isArray(parsed)) currentGalleryImageUrls = parsed;
  } catch {
    return { error: "Gallery image data is invalid." };
  }

  // Track newly uploaded images for rollback on error
  const newlyUploadedPublicIds: string[] = [];

  try {
    let mainImageUrl: string | null = currentMainImageUrl || null;
    if (mainImageFile && mainImageFile.size > 0) {
      const result = await uploadImageWithId(mainImageFile);
      mainImageUrl = result.url;
      newlyUploadedPublicIds.push(result.publicId);
    }

    let galleryImageUrls: string[] = [...currentGalleryImageUrls];
    for (const file of galleryImageFiles) {
      if (file && file.size > 0) {
        const result = await uploadImageWithId(file);
        galleryImageUrls.push(result.url);
        newlyUploadedPublicIds.push(result.publicId);
      }
    }

    const row = {
      name,
      price: data.price,
      original_price: data.originalPrice > 0 ? data.originalPrice : null,
      category,
      subcategory,
      stock: data.stock,
      sizes,
      colors,
      short_description: shortDescription,
      long_description: longDescription,
      sizing_and_fit: sizingAndFit,
      materials_and_care: materialsAndCare,
      is_featured: isFeatured,
      display_on_homepage: displayOnHomepage,
      rating: Number.isFinite(data.rating) ? data.rating : 0,
      review_count: Number.isFinite(data.reviewCount) ? data.reviewCount : 0,
      main_image: mainImageUrl,
      gallery_images: galleryImageUrls,
      color_swatches: colorSwatches,
    };

    let savedSlug: string;
    if (productId) {
      // Edit: the slug is intentionally NOT part of the update.
      const { data: updated, error } = await supabaseAdmin
        .from("products")
        .update(row)
        .eq("id", productId)
        .select("slug")
        .single();
      if (error) throw error;
      savedSlug = updated.slug;
    } else {
      const { data: created, error } = await supabaseAdmin
        .from("products")
        .insert({ ...row, slug: generatedSlug })
        .select("slug")
        .single();
      if (error) throw error;
      savedSlug = created.slug;
    }

    // Comprehensive revalidation for all affected pages
    revalidatePath("/"); // Homepage (featured products, just for you)
    revalidatePath(`/products/${savedSlug}`); // Individual product page
    revalidatePath("/collections/all"); // All products collection
    revalidatePath(`/collections/${category}`); // Specific category page
    revalidatePath("/admin/products"); // Admin products page

    return { success: true, message: "Product saved successfully!" };
  } catch (error: any) {
    console.error("Product save error:", error);

    // ROLLBACK: Delete newly uploaded images from Cloudinary
    if (newlyUploadedPublicIds.length > 0) {
      console.log("Rolling back Cloudinary uploads:", newlyUploadedPublicIds);
      await deleteCloudinaryImages(newlyUploadedPublicIds);
    }

    // 23505 = Postgres unique_violation (duplicate slug)
    if (error?.code === "23505") {
      return { error: "A product with this name already exists (duplicate slug). Please use a different name." };
    }
    return { error: error.message || "Failed to save product. Please check server logs." };
  }
}

export async function deleteProduct(prevState: any, formData: FormData) {
  const auth = await requireAdminAction();
  if (!auth.ok) {
    redirect("/admin/products?error=" + encodeURIComponent(auth.error));
  }

  const productId = formData.get("productId") as string;

  try {
    // Get product details before deletion to know which paths to revalidate
    const { data: existing, error: fetchError } = await supabaseAdmin
      .from("products")
      .select("slug, category, main_image, gallery_images")
      .eq("id", productId)
      .single();
    if (fetchError) throw fetchError;

    const productSlug = existing.slug as string | null;
    const productCategory = existing.category as string | null;

    // Extract image URLs for Cloudinary cleanup
    const mainImageUrl = existing.main_image as string | null;
    const galleryImageUrls = (existing.gallery_images || []) as string[];

    const { error: deleteError } = await supabaseAdmin
      .from("products")
      .delete()
      .eq("id", productId);
    if (deleteError) throw deleteError;

    // Delete images from Cloudinary
    const publicIdsToDelete: string[] = [];
    if (mainImageUrl) {
      const id = extractPublicId(mainImageUrl);
      if (id) publicIdsToDelete.push(id);
    }
    for (const url of galleryImageUrls) {
      const id = extractPublicId(url);
      if (id) publicIdsToDelete.push(id);
    }
    if (publicIdsToDelete.length > 0) {
      console.log("Deleting Cloudinary images:", publicIdsToDelete);
      await deleteCloudinaryImages(publicIdsToDelete);
    }

    // Comprehensive revalidation for all affected pages
    revalidatePath("/"); // Homepage
    if (productSlug) {
      revalidatePath(`/products/${productSlug}`); // Individual product page
    }
    revalidatePath("/collections/all"); // All products collection
    if (productCategory) {
      revalidatePath(`/collections/${productCategory}`); // Specific category page
    }
    revalidatePath("/admin/products"); // Admin products page
  } catch (error: any) {
    console.error("Delete Product Error:", error);
    redirect(
      "/admin/products?error=" +
        encodeURIComponent(error.message || "Failed to delete product.")
    );
  }

  // Success redirect - only reached if try block completes without errors
  redirect(
    "/admin/products?success=" +
      encodeURIComponent("Product deleted successfully!")
  );
}
