"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import cloudinary from "@/lib/cloudinary"; // Assuming image uploads are involved
import { supabaseAdmin } from "@/lib/supabase";
import { requireAdminAction } from "@/lib/auth/requireAdmin";
import {
  cleanText, hasImageSignature, makeSlug, MAX_GALLERY_IMAGES, normalizeCategory,
  normalizeSwatches, parseSizes, parseWholeNumber, validateImageFile,
} from "@/lib/productInput";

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

export type ProductFieldErrors = Partial<
  Record<
    | "name" | "category" | "price" | "originalPrice" | "stock"
    | "mainImage" | "galleryImages" | "sizes" | "colorSwatches",
    string
  >
>;

export interface ProductActionState {
  success?: boolean;
  message?: string;
  error?: string;
  fieldErrors?: ProductFieldErrors;
}

function isFile(v: unknown): v is File {
  return typeof v === "object" && v !== null && typeof (v as File).arrayBuffer === "function" && (v as File).size > 0;
}

// Server-side image check: type, size and real file signature.
async function checkImage(file: File): Promise<string | null> {
  const basic = validateImageFile(file);
  if (basic) return basic;
  const head = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  if (!hasImageSignature(head)) return "File is not a valid JPG, PNG or WebP image.";
  return null;
}

export async function createOrUpdateProduct(
  prevState: any,
  formData: FormData
): Promise<ProductActionState> {
  const auth = await requireAdminAction();
  if (!auth.ok) return { error: auth.error };

  const productId = ((formData.get("productId") as string | null) || "").trim() || null;
  const fieldErrors: ProductFieldErrors = {};

  const name = cleanText(formData.get("name"));
  if (!name) fieldErrors.name = "Product name is required.";

  const category = normalizeCategory(formData.get("category"));
  if (!category) fieldErrors.category = "Please choose or add a category.";

  const priceR = parseWholeNumber(formData.get("price"), { required: true, label: "Price" });
  if (!priceR.ok) fieldErrors.price = priceR.error;
  const origR = parseWholeNumber(formData.get("originalPrice"), { label: "Original price" });
  if (!origR.ok) fieldErrors.originalPrice = origR.error;
  const stockR = parseWholeNumber(formData.get("stock"), { label: "Stock" });
  if (!stockR.ok) fieldErrors.stock = stockR.error;

  const sizes = parseSizes(formData.get("sizes"));

  let swatchInput: unknown = [];
  try {
    const raw = formData.get("colorSwatches");
    swatchInput = typeof raw === "string" && raw ? JSON.parse(raw) : [];
  } catch {
    fieldErrors.colorSwatches = "Colors could not be read. Please re-add them.";
  }
  const { swatches: colorSwatches, colors } = normalizeSwatches(swatchInput);

  // --- Images -------------------------------------------------------------
  const mainEntry = formData.get("mainImage");
  const mainImageFile = isFile(mainEntry) ? mainEntry : null;
  const galleryImageFiles = formData.getAll("galleryImages").filter(isFile);
  const keptGalleryRaw: string[] = [];
  try {
    const parsed = JSON.parse((formData.get("currentGalleryImageUrls") as string) || "[]");
    if (Array.isArray(parsed)) {
      for (const u of parsed) if (typeof u === "string") keptGalleryRaw.push(u);
    }
  } catch {
    fieldErrors.galleryImages = "Gallery image data is invalid. Please reload the page.";
  }
  const requestedMainUrl = cleanText(formData.get("currentMainImageUrl"));

  if (mainImageFile) {
    const err = await checkImage(mainImageFile);
    if (err) fieldErrors.mainImage = err;
  }
  if (!fieldErrors.galleryImages) {
    if (keptGalleryRaw.length + galleryImageFiles.length > MAX_GALLERY_IMAGES) {
      fieldErrors.galleryImages = `At most ${MAX_GALLERY_IMAGES} gallery images.`;
    } else {
      for (const f of galleryImageFiles) {
        const err = await checkImage(f);
        if (err) {
          fieldErrors.galleryImages = `${f.name || "Image"}: ${err}`;
          break;
        }
      }
    }
  }

  // On edit, trust only URLs that already belong to the stored product.
  type ExistingRow = {
    slug: string; category: string | null; main_image: string | null; gallery_images: string[] | null;
  };
  let existing = null as ExistingRow | null;
  if (productId) {
    const { data, error } = await supabaseAdmin
      .from("products")
      .select("slug, category, main_image, gallery_images")
      .eq("id", productId)
      .maybeSingle();
    if (error || !data) return { error: "Product not found. It may have been deleted." };
    existing = data as ExistingRow;
  }
  const existingMain = existing?.main_image ?? null;
  const existingGallery = existing?.gallery_images ?? [];
  const keptMainUrl = existingMain && requestedMainUrl === existingMain ? existingMain : null;
  const keptGallery = keptGalleryRaw.filter((u) => existingGallery.includes(u));

  if (!mainImageFile && !keptMainUrl) {
    fieldErrors.mainImage = fieldErrors.mainImage ?? "A main image is required.";
  }

  if (Object.keys(fieldErrors).length > 0 || !name || !priceR.ok || !stockR.ok || !origR.ok) {
    return { error: "Please fix the highlighted fields.", fieldErrors };
  }

  // Track newly uploaded images for rollback on error
  const newlyUploadedPublicIds: string[] = [];

  try {
    let mainImageUrl: string | null = keptMainUrl;
    if (mainImageFile) {
      const result = await uploadImageWithId(mainImageFile);
      mainImageUrl = result.url;
      newlyUploadedPublicIds.push(result.publicId);
    }

    const galleryImageUrls: string[] = [...keptGallery];
    for (const file of galleryImageFiles) {
      const result = await uploadImageWithId(file);
      galleryImageUrls.push(result.url);
      newlyUploadedPublicIds.push(result.publicId);
    }

    // rating / review_count are intentionally not written: the DB defaults
    // apply on create and existing values are preserved on edit.
    const row = {
      name,
      price: priceR.value as number,
      original_price: origR.value && origR.value > 0 ? origR.value : null,
      category,
      subcategory: cleanText(formData.get("subcategory")),
      stock: stockR.value ?? 0,
      sizes,
      colors,
      short_description: cleanText(formData.get("shortDescription")),
      long_description: cleanText(formData.get("longDescription")),
      sizing_and_fit: cleanText(formData.get("sizingAndFit")),
      materials_and_care: cleanText(formData.get("materialsAndCare")),
      is_featured: formData.get("isFeatured") === "on",
      display_on_homepage: formData.get("displayOnHomepage") === "on",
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
        .insert({ ...row, slug: makeSlug(name) })
        .select("slug")
        .single();
      if (error) throw error;
      savedSlug = created.slug;
    }

    // Cleanup: remove images that were replaced or removed (best effort, after DB success)
    const orphanIds: string[] = [];
    if (existingMain && existingMain !== mainImageUrl) {
      const id = extractPublicId(existingMain);
      if (id) orphanIds.push(id);
    }
    for (const u of existingGallery) {
      if (!galleryImageUrls.includes(u)) {
        const id = extractPublicId(u);
        if (id) orphanIds.push(id);
      }
    }
    if (orphanIds.length > 0) await deleteCloudinaryImages(orphanIds);

    revalidatePath("/");
    revalidatePath(`/products/${savedSlug}`);
    revalidatePath("/collections/all");
    revalidatePath(`/collections/${category}`);
    if (existing?.category && existing.category !== category) {
      revalidatePath(`/collections/${existing.category}`);
    }
    revalidatePath("/admin/products");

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
      return {
        error: "A product with this name already exists.",
        fieldErrors: { name: "A product with this name already exists (duplicate slug). Please use a different name." },
      };
    }
    // Cloudinary errors carry http_code; keep the form data and say what failed
    if (error?.http_code || /cloudinary|upload/i.test(String(error?.message))) {
      return {
        error: "Image upload failed. Your form is kept; please try again.",
        fieldErrors: { mainImage: "Image upload failed. Please try again or use a smaller image." },
      };
    }
    return { error: error?.message || "Failed to save product. Please check server logs." };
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
