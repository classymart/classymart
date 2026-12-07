"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { supabaseAdmin } from "@/lib/supabase";
import { requireAdminAction } from "@/lib/auth/requireAdmin";

export interface CategoryActionResult {
  ok: boolean;
  message: string;
}

const SLUG_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
// "all" is the all-products page; "new" would be confusing next to admin routes.
const RESERVED = new Set(["all", "new"]);

function refresh() {
  revalidateTag("categories");
  revalidateTag("products");
  revalidatePath("/");
  revalidatePath("/collections/[collectionHandle]", "page");
  revalidatePath("/admin/categories");
}

function slugifyName(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function cleanName(raw: unknown): string {
  return typeof raw === "string" ? raw.trim().replace(/\s+/g, " ") : "";
}

function failure(error: any, fallback: string): CategoryActionResult {
  // 42P01 / PGRST205: the categories table does not exist yet.
  if (error?.code === "42P01" || error?.code === "PGRST205") {
    return { ok: false, message: "The categories table is missing. Run migration 005_categories.sql first." };
  }
  console.error("Category action error:", error);
  return { ok: false, message: fallback };
}

export async function createCategory(nameRaw: string, slugRaw?: string): Promise<CategoryActionResult> {
  const auth = await requireAdminAction();
  if (!auth.ok) return { ok: false, message: auth.error };

  const name = cleanName(nameRaw);
  if (name.length < 1 || name.length > 60) return { ok: false, message: "Name must be 1 to 60 characters." };

  const typedSlug = typeof slugRaw === "string" ? slugRaw.trim().toLowerCase() : "";
  const slug = typedSlug || slugifyName(name);
  if (!slug || !SLUG_RE.test(slug)) {
    return {
      ok: false,
      message: "Enter a URL name using English letters, numbers and hyphens only (for example: polo-shirts).",
    };
  }
  if (RESERVED.has(slug)) return { ok: false, message: `"${slug}" is reserved. Choose another URL name.` };

  try {
    const { data: last, error: lastError } = await supabaseAdmin
      .from("categories")
      .select("sort_order")
      .order("sort_order", { ascending: false })
      .limit(1);
    if (lastError) throw lastError;
    const nextOrder = ((last?.[0]?.sort_order as number | undefined) ?? 0) + 10;

    const { error } = await supabaseAdmin.from("categories").insert({ slug, name, sort_order: nextOrder });
    if (error) {
      if (error.code === "23505") return { ok: false, message: "A category with this URL name already exists." };
      throw error;
    }
    refresh();
    return { ok: true, message: `Added "${name}".` };
  } catch (error) {
    return failure(error, "Could not add the category.");
  }
}

export async function renameCategory(slug: string, nameRaw: string): Promise<CategoryActionResult> {
  const auth = await requireAdminAction();
  if (!auth.ok) return { ok: false, message: auth.error };

  const name = cleanName(nameRaw);
  if (name.length < 1 || name.length > 60) return { ok: false, message: "Name must be 1 to 60 characters." };

  try {
    const { error } = await supabaseAdmin.from("categories").update({ name }).eq("slug", slug);
    if (error) throw error;
    refresh();
    return { ok: true, message: "Renamed. The web address did not change." };
  } catch (error) {
    return failure(error, "Could not rename the category.");
  }
}

export async function setCategoryActive(slug: string, active: boolean): Promise<CategoryActionResult> {
  const auth = await requireAdminAction();
  if (!auth.ok) return { ok: false, message: auth.error };

  try {
    const { error } = await supabaseAdmin.from("categories").update({ is_active: !!active }).eq("slug", slug);
    if (error) throw error;
    refresh();
    return { ok: true, message: active ? "Category is visible again." : "Category hidden from the shop." };
  } catch (error) {
    return failure(error, "Could not update the category.");
  }
}

export async function moveCategory(slug: string, direction: "up" | "down"): Promise<CategoryActionResult> {
  const auth = await requireAdminAction();
  if (!auth.ok) return { ok: false, message: auth.error };

  try {
    const { data, error } = await supabaseAdmin
      .from("categories")
      .select("slug, sort_order")
      .order("sort_order", { ascending: true })
      .order("name", { ascending: true });
    if (error) throw error;

    const list = (data ?? []) as Array<{ slug: string; sort_order: number }>;
    const index = list.findIndex((c) => c.slug === slug);
    const target = direction === "up" ? index - 1 : index + 1;
    if (index < 0 || target < 0 || target >= list.length) return { ok: true, message: "Already at the end." };

    [list[index], list[target]] = [list[target], list[index]];
    // Re-number 10, 20, 30... so equal sort_order values can never make the order ambiguous.
    for (let i = 0; i < list.length; i++) {
      const want = (i + 1) * 10;
      if (list[i].sort_order !== want) {
        const { error: updateError } = await supabaseAdmin
          .from("categories")
          .update({ sort_order: want })
          .eq("slug", list[i].slug);
        if (updateError) throw updateError;
      }
    }
    refresh();
    return { ok: true, message: "Order updated." };
  } catch (error) {
    return failure(error, "Could not change the order.");
  }
}

export async function deleteCategory(slug: string): Promise<CategoryActionResult> {
  const auth = await requireAdminAction();
  if (!auth.ok) return { ok: false, message: auth.error };

  try {
    const { count, error: countError } = await supabaseAdmin
      .from("products")
      .select("id", { count: "exact", head: true })
      .eq("category", slug);
    if (countError) throw countError;
    if ((count ?? 0) > 0) {
      return {
        ok: false,
        message: `${count} product${count === 1 ? "" : "s"} still use this category. Move them to another category first, or hide this category instead.`,
      };
    }

    const { error } = await supabaseAdmin.from("categories").delete().eq("slug", slug);
    if (error) {
      // 23503 = foreign_key_violation: a product references it (last line of defence)
      if (error.code === "23503") {
        return { ok: false, message: "Products still use this category, so it cannot be deleted." };
      }
      throw error;
    }
    refresh();
    return { ok: true, message: "Category deleted." };
  } catch (error) {
    return failure(error, "Could not delete the category.");
  }
}
