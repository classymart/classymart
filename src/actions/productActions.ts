"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { redirect } from "next/navigation";
import cloudinary from "@/lib/cloudinary"; // Assuming image uploads are involved
import { supabaseAdmin } from "@/lib/supabase";
import { requireAdminAction } from "@/lib/auth/requireAdmin";
import {
  cleanText, makeSlug, MAX_GALLERY_IMAGES, normalizeCategory,
  normalizeSwatches, parseSizes, parseWholeNumber, SIZES_REQUIRED_MESSAGE,
} from "@/lib/productInput";
import { checkImage, isFile, uploadImageWithId } from "@/lib/imageServer";
import { getCategoryChoices } from "@/lib/catalog";

// Extract publicId from Cloudinary URL
// URL format: https://res.cloudinary.com/xxx/image/upload/v123/folder/abc123.jpg
function extractPublicId(url: string): string | null {
  if (!url || !url.includes('cloudinary.com')) return null;
  const match = url.match(/\/upload\/(?:v\d+\/)?(.+?)(?:\.[^.]+)?$/);
  return match ? match[1] : null;
}

/**
 * Public IDs of every image some product row still points at (main, gallery,
 * hero desktop/mobile). Returns null when the table could not be read: callers
 * must then delete nothing (a leftover file is harmless, a missing one is not).
 */
async function referencedPublicIds(): Promise<Set<string> | null> {
  let res: { data: any[] | null; error: any } = await supabaseAdmin
    .from("products")
    .select("main_image, gallery_images, hero_image_desktop, hero_image_mobile");
  if (res.error) {
    // Hero columns missing (migration 004 not run yet): check the rest.
    res = await supabaseAdmin.from("products").select("main_image, gallery_images");
  }
  if (res.error || !res.data) {
    console.error("Could not read product images before deleting; nothing deleted:", res.error);
    return null;
  }
  const ids = new Set<string>();
  for (const row of res.data) {
    const urls = [row.main_image, ...(row.gallery_images ?? []), row.hero_image_desktop, row.hero_image_mobile];
    for (const u of urls) {
      if (typeof u !== "string") continue;
      const id = extractPublicId(u);
      if (id) ids.add(id);
    }
  }
  return ids;
}

/**
 * Delete images from Cloudinary, skipping any public ID that a product row
 * still references (e.g. two overlapping saves of one product, or two rows
 * sharing a URL). Never throws.
 */
async function deleteCloudinaryImages(publicIds: string[]): Promise<void> {
  const unique = Array.from(new Set(publicIds));
  if (unique.length === 0) return;
  let stillUsed: Set<string> | null = null;
  try {
    stillUsed = await referencedPublicIds();
  } catch (error) {
    console.error("Could not read product images before deleting; nothing deleted:", error);
  }
  if (!stillUsed) return;
  for (const publicId of unique) {
    if (stillUsed.has(publicId)) {
      console.warn(`Kept Cloudinary image ${publicId}: a product still uses it.`);
      continue;
    }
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
    | "mainImage" | "galleryImages" | "sizes" | "colorSwatches"
    | "heroDesktopImage" | "heroMobileImage" | "heroOrder",
    string
  >
>;

export interface ProductActionState {
  success?: boolean;
  message?: string;
  error?: string;
  fieldErrors?: ProductFieldErrors;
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

  // Category must be one of the categories table rows (no free text). While the
  // table does not exist yet (migration 005 not run) the old normalized value is kept.
  const submittedCategory = formData.get("category");
  const { choices: categoryChoices, tableMode: categoryTableMode } = await getCategoryChoices();
  const category = categoryTableMode
    ? categoryChoices.find((c) => c.slug === submittedCategory)?.slug ?? ""
    : normalizeCategory(submittedCategory);
  if (!category) fieldErrors.category = "Please choose a category from the list.";

  const priceR = parseWholeNumber(formData.get("price"), { required: true, label: "Price" });
  if (!priceR.ok) fieldErrors.price = priceR.error;
  const origR = parseWholeNumber(formData.get("originalPrice"), { label: "Original price" });
  if (!origR.ok) fieldErrors.originalPrice = origR.error;
  const stockR = parseWholeNumber(formData.get("stock"), { label: "Stock" });
  if (!stockR.ok) fieldErrors.stock = stockR.error;

  const sizes = parseSizes(formData.get("sizes"));
  // The shop requires the customer to pick a size, so a product without one could never be ordered.
  if (sizes.length === 0) fieldErrors.sizes = SIZES_REQUIRED_MESSAGE;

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

  // --- Homepage hero banners ------------------------------------------------
  const isHero = formData.get("isHero") === "on";
  const heroDesktopEntry = formData.get("heroDesktopImage");
  const heroMobileEntry = formData.get("heroMobileImage");
  const heroDesktopFile = isFile(heroDesktopEntry) ? heroDesktopEntry : null;
  const heroMobileFile = isFile(heroMobileEntry) ? heroMobileEntry : null;
  const requestedHeroDesktopUrl = cleanText(formData.get("currentHeroDesktopUrl"));
  const requestedHeroMobileUrl = cleanText(formData.get("currentHeroMobileUrl"));
  const removeHeroMobile = formData.get("removeHeroMobile") === "1";

  let heroOrder: number | null = null;
  if (isHero) {
    const raw = String(formData.get("heroOrder") ?? "").trim();
    if (raw) {
      const n = Number(raw);
      if (Number.isInteger(n) && n >= 1 && n <= 99) heroOrder = n;
      else fieldErrors.heroOrder = "Position must be a whole number from 1 to 99.";
    }
  }
  if (heroDesktopFile) {
    const err = await checkImage(heroDesktopFile);
    if (err) fieldErrors.heroDesktopImage = `Desktop banner: ${err}`;
  }
  if (heroMobileFile) {
    const err = await checkImage(heroMobileFile);
    if (err) fieldErrors.heroMobileImage = `Mobile banner: ${err}`;
  }

  // Do the hero columns exist yet? (They are added by supabase/migrations/004_hero_banners.sql.)
  // Until then, products still save normally; only ticking Hero is refused.
  const heroProbe = await supabaseAdmin
    .from("products")
    .select("is_hero, hero_image_desktop, hero_image_mobile")
    .limit(1);
  const heroColumns = !heroProbe.error;
  if (!heroColumns && isHero) {
    fieldErrors.heroDesktopImage =
      "Hero banners are not set up in the database yet. Ask your developer to run migration 004_hero_banners.sql.";
  }

  // On edit, trust only URLs that already belong to the stored product.
  type ExistingRow = {
    slug: string; category: string | null; main_image: string | null; gallery_images: string[] | null;
    hero_image_desktop?: string | null; hero_image_mobile?: string | null;
  };
  let existing = null as ExistingRow | null;
  if (productId) {
    const { data, error } = await supabaseAdmin
      .from("products")
      .select(
        heroColumns
          ? "slug, category, main_image, gallery_images, hero_image_desktop, hero_image_mobile"
          : "slug, category, main_image, gallery_images"
      )
      .eq("id", productId)
      .maybeSingle();
    if (error || !data) return { error: "Product not found. It may have been deleted." };
    existing = data as unknown as ExistingRow;
  }
  const existingHeroDesktop = existing?.hero_image_desktop ?? null;
  const existingHeroMobile = existing?.hero_image_mobile ?? null;
  const keptHeroDesktop =
    existingHeroDesktop && requestedHeroDesktopUrl === existingHeroDesktop ? existingHeroDesktop : null;
  const keptHeroMobile =
    !removeHeroMobile && existingHeroMobile && requestedHeroMobileUrl === existingHeroMobile
      ? existingHeroMobile
      : null;
  if (isHero && heroColumns && !heroDesktopFile && !keptHeroDesktop && !fieldErrors.heroDesktopImage) {
    fieldErrors.heroDesktopImage = "Hero needs a desktop banner. Upload one or untick Hero.";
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
  // Once the row is written it points at the new uploads: from then on they
  // must never be rolled back, whatever fails afterwards.
  let dbWritten = false;
  let savedSlug = "";
  let orphanIds: string[] = [];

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

    // Hero banners: new upload replaces the old one; unticking Hero keeps the saved banners.
    let heroDesktopUrl: string | null = keptHeroDesktop;
    let heroMobileUrl: string | null = keptHeroMobile;
    if (heroColumns) {
      if (heroDesktopFile) {
        const result = await uploadImageWithId(heroDesktopFile);
        heroDesktopUrl = result.url;
        newlyUploadedPublicIds.push(result.publicId);
      }
      if (heroMobileFile) {
        const result = await uploadImageWithId(heroMobileFile);
        heroMobileUrl = result.url;
        newlyUploadedPublicIds.push(result.publicId);
      }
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
      main_image: mainImageUrl,
      gallery_images: galleryImageUrls,
      color_swatches: colorSwatches,
      ...(heroColumns
        ? {
            is_hero: isHero,
            hero_order: isHero ? heroOrder : null,
            hero_image_desktop: heroDesktopUrl,
            hero_image_mobile: heroMobileUrl,
          }
        : {}),
    };

    if (productId) {
      // Edit: the slug is intentionally NOT part of the update.
      const { data: updated, error } = await supabaseAdmin
        .from("products")
        .update(row)
        .eq("id", productId)
        .select("slug")
        .single();
      if (error) throw error;
      dbWritten = true;
      savedSlug = updated.slug;
    } else {
      const { data: created, error } = await supabaseAdmin
        .from("products")
        .insert({ ...row, slug: makeSlug(name) })
        .select("slug")
        .single();
      if (error) throw error;
      dbWritten = true;
      savedSlug = created.slug;
    }

    // Images that were replaced or removed (deleted below, after the save).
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
    if (heroColumns) {
      for (const [oldUrl, newUrl] of [
        [existingHeroDesktop, heroDesktopUrl],
        [existingHeroMobile, heroMobileUrl],
      ] as const) {
        if (oldUrl && oldUrl !== newUrl) {
          const id = extractPublicId(oldUrl);
          if (id) orphanIds.push(id);
        }
      }
    }
  } catch (error: any) {
    console.error("Product save error:", error);

    // ROLLBACK only if the row was NOT written. If it was, the row points at the
    // new uploads and deleting them would leave the product with missing images:
    // keep them and report the save as done (it is).
    if (dbWritten) {
      console.error("Product row was saved before the error; uploads kept:", newlyUploadedPublicIds);
    } else {
      if (newlyUploadedPublicIds.length > 0) {
        console.log("Rolling back Cloudinary uploads:", newlyUploadedPublicIds);
        await deleteCloudinaryImages(newlyUploadedPublicIds);
      }
      return saveErrorResult(error);
    }
  }

  // --- After a successful save: best effort, never turns the save into an error.
  try {
    if (orphanIds.length > 0) await deleteCloudinaryImages(orphanIds);
  } catch (error) {
    console.error("Image cleanup after save failed (product is saved):", error);
  }
  try {
    revalidatePath("/");
    revalidatePath(`/products/${savedSlug}`);
    revalidatePath("/collections/all");
    revalidateTag("products");
    revalidatePath("/collections/[collectionHandle]", "page");
    if (existing?.category && existing.category !== category) {
      revalidatePath(`/collections/${existing.category}`);
    }
    revalidatePath("/admin/products");
  } catch (error) {
    console.error("Revalidation after save failed (product is saved):", error);
  }

  return { success: true, message: "Product saved successfully!" };
}

/** User-facing result for a save that failed before the product row was written. */
function saveErrorResult(error: any): ProductActionState {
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
    // Hero banners (column may not exist before migration 004): best effort.
    const { data: heroRow } = await supabaseAdmin
      .from("products")
      .select("hero_image_desktop, hero_image_mobile")
      .eq("id", productId)
      .maybeSingle();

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
    for (const url of [heroRow?.hero_image_desktop, heroRow?.hero_image_mobile]) {
      if (url) {
        const id = extractPublicId(url as string);
        if (id) publicIdsToDelete.push(id);
      }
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
    revalidateTag("products");
    revalidatePath("/collections/[collectionHandle]", "page");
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
