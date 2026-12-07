"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowDown, ArrowUp, Eye, EyeOff, Pencil, Trash2, Check, X } from "lucide-react";
import {
  createCategory,
  deleteCategory,
  moveCategory,
  renameCategory,
  setCategoryActive,
  type CategoryActionResult,
} from "@/actions/categoryActions";
import type { AdminCategory } from "@/lib/catalog";

interface Props {
  categories: AdminCategory[];
  tableReady: boolean;
  unlinked: number;
}

const btn =
  "inline-flex h-10 min-w-10 items-center justify-center gap-1.5 rounded-lg border border-white/10 px-3 text-sm text-soft-white/90 transition-colors hover:bg-white/5 disabled:cursor-not-allowed disabled:opacity-40";
const input =
  "h-11 w-full rounded-lg border border-white/15 bg-transparent px-3 text-sm text-soft-white placeholder:text-soft-white/40 focus:border-primary focus:outline-none";

export default function CategoriesManager({ categories, tableReady, unlinked }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [editName, setEditName] = useState("");

  function run(action: () => Promise<CategoryActionResult>, after?: () => void) {
    startTransition(async () => {
      const result = await action();
      if (result.ok) {
        toast.success(result.message);
        after?.();
        router.refresh();
      } else {
        toast.error(result.message);
      }
    });
  }

  return (
    <div className="max-w-3xl pb-12 pt-4 md:pt-0">
      <h1 className="mb-1 text-2xl font-bold">Categories</h1>
      <p className="mb-6 text-sm text-muted-foreground">
        These categories appear as buttons on the homepage and in the shop filters. Pick one for each
        product in the product form.
      </p>

      {!tableReady && (
        <div className="mb-6 rounded-lg border border-amber-500/40 bg-amber-500/10 p-4 text-sm text-amber-200">
          The categories table does not exist yet. Ask your developer to run{" "}
          <code>005_categories.sql</code> in Supabase. Until then, categories are read from the products.
        </div>
      )}
      {tableReady && unlinked > 0 && (
        <div className="mb-6 rounded-lg border border-amber-500/40 bg-amber-500/10 p-4 text-sm text-amber-200">
          {unlinked} product{unlinked === 1 ? "" : "s"} still use an old category that is not in this list, so
          {unlinked === 1 ? " it does" : " they do"} not appear under any category button. Open each product, choose a
          category and Save.
        </div>
      )}

      {/* Add */}
      <form
        className="mb-8 rounded-xl border border-white/10 p-4"
        onSubmit={(e) => {
          e.preventDefault();
          run(() => createCategory(name, slug), () => {
            setName("");
            setSlug("");
          });
        }}
      >
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-muted-foreground">Add a category</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-sm">
            <span className="mb-1 block">Name (shown to customers)</span>
            <input
              className={input}
              value={name}
              maxLength={60}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Polo Shirts"
              required
            />
          </label>
          <label className="text-sm">
            <span className="mb-1 block">
              Web address <span className="text-muted-foreground">(optional, English only)</span>
            </span>
            <input
              className={input}
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
              placeholder="made from the name, e.g. polo-shirts"
              autoCapitalize="none"
            />
          </label>
        </div>
        <p className="mt-2 text-xs text-muted-foreground">
          The web address can not be changed later, so renaming never breaks links. If the name is not in
          English, type an English web address.
        </p>
        <button type="submit" disabled={pending || !name.trim()} className={`${btn} mt-3 bg-primary text-primary-foreground`}>
          Add category
        </button>
      </form>

      {/* List */}
      {categories.length === 0 ? (
        <p className="text-sm text-muted-foreground">No categories yet.</p>
      ) : (
        <ul className="space-y-2">
          {categories.map((c, i) => (
            <li
              key={c.slug}
              className={`flex flex-wrap items-center gap-3 rounded-xl border border-white/10 p-3 ${
                c.isActive ? "" : "opacity-60"
              }`}
            >
              <div className="flex flex-col">
                <button
                  type="button"
                  className={`${btn} h-9 min-w-9 px-2`}
                  disabled={pending || i === 0}
                  onClick={() => run(() => moveCategory(c.slug, "up"))}
                  aria-label={`Move ${c.name} up`}
                >
                  <ArrowUp size={16} />
                </button>
                <button
                  type="button"
                  className={`${btn} mt-1 h-9 min-w-9 px-2`}
                  disabled={pending || i === categories.length - 1}
                  onClick={() => run(() => moveCategory(c.slug, "down"))}
                  aria-label={`Move ${c.name} down`}
                >
                  <ArrowDown size={16} />
                </button>
              </div>

              <div className="min-w-0 flex-1">
                {editing === c.slug ? (
                  <form
                    className="flex gap-2"
                    onSubmit={(e) => {
                      e.preventDefault();
                      run(() => renameCategory(c.slug, editName), () => setEditing(null));
                    }}
                  >
                    <input
                      className={input}
                      value={editName}
                      maxLength={60}
                      autoFocus
                      onChange={(e) => setEditName(e.target.value)}
                    />
                    <button type="submit" className={btn} disabled={pending || !editName.trim()} aria-label="Save name">
                      <Check size={16} />
                    </button>
                    <button type="button" className={btn} onClick={() => setEditing(null)} aria-label="Cancel">
                      <X size={16} />
                    </button>
                  </form>
                ) : (
                  <>
                    <p className="truncate font-medium">
                      {c.name}
                      {!c.isActive && <span className="ml-2 text-xs text-amber-300">Hidden</span>}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      /collections/{c.slug} · {c.productCount} product{c.productCount === 1 ? "" : "s"}
                    </p>
                  </>
                )}
              </div>

              {editing !== c.slug && (
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    className={btn}
                    disabled={pending}
                    onClick={() => {
                      setEditing(c.slug);
                      setEditName(c.name);
                    }}
                  >
                    <Pencil size={16} /> Rename
                  </button>
                  <button
                    type="button"
                    className={btn}
                    disabled={pending}
                    onClick={() => run(() => setCategoryActive(c.slug, !c.isActive))}
                  >
                    {c.isActive ? <EyeOff size={16} /> : <Eye size={16} />} {c.isActive ? "Hide" : "Show"}
                  </button>
                  <button
                    type="button"
                    className={btn}
                    disabled={pending || c.productCount > 0}
                    title={c.productCount > 0 ? `${c.productCount} products use this category` : "Delete category"}
                    onClick={() => {
                      if (window.confirm(`Delete the category "${c.name}"?`)) run(() => deleteCategory(c.slug));
                    }}
                  >
                    <Trash2 size={16} /> Delete
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      <p className="mt-4 text-xs text-muted-foreground">
        A category with products can not be deleted: hide it instead. Hidden categories disappear from the
        shop buttons, but their products stay in All products.
      </p>
    </div>
  );
}
