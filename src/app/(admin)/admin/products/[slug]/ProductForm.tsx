"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  createOrUpdateProduct,
  type ProductFieldErrors,
} from "@/actions/productActions";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { AdminInput } from "@/components/admin/AdminInput";
import { AdminTextarea } from "@/components/admin/AdminTextarea";
import { ColorSwatchManager } from "@/components/admin/ColorSwatchManager";
import {
  MAX_GALLERY_IMAGES,
  MAX_IMAGE_BYTES,
  MAX_ORIGINAL_IMAGE_BYTES,
  normalizeCategory,
  parseSizes,
  parseWholeNumber,
  validateImageFile,
} from "@/lib/productInput";

interface ProductFormProps {
  product: any | null;
  categories?: string[];
}

const NEW_CATEGORY = "__new__";
const FIELD_ORDER: Array<keyof ProductFieldErrors> = [
  "name", "category", "price", "originalPrice", "stock",
  "mainImage", "galleryImages", "sizes", "colorSwatches",
];

// Downscale big phone photos in the browser (no dependencies) so uploads stay small.
async function prepareImage(file: File): Promise<File> {
  const typeErr = validateImageFile(file, MAX_ORIGINAL_IMAGE_BYTES);
  if (typeErr) throw new Error(typeErr);
  if (file.size <= 1.5 * 1024 * 1024) return file;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 2000 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob: Blob | null = await new Promise((res) => canvas.toBlob(res, "image/webp", 0.85));
    if (blob && blob.type === "image/webp" && blob.size < file.size) {
      return new File([blob], file.name.replace(/\.\w+$/, "") + ".webp", { type: "image/webp" });
    }
  } catch {
    /* fall through to the original file */
  }
  if (file.size > MAX_IMAGE_BYTES) {
    throw new Error(`Image is too large (max ${MAX_IMAGE_BYTES / 1024 / 1024} MB).`);
  }
  return file;
}

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={`${id}-error`} role="alert" className="mt-1 text-sm text-red-400">
      {message}
    </p>
  );
}

function Req() {
  return <span className="text-red-400" aria-hidden> *</span>;
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-white/10 bg-white/5 p-4 space-y-4">
      <h2 className="text-lg font-semibold">{title}</h2>
      {children}
    </section>
  );
}

interface NewImage { id: string; file: File; url: string }

const ProductForm: React.FC<ProductFormProps> = ({ product, categories = [] }) => {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [errors, setErrors] = useState<ProductFieldErrors>({});
  const formRef = useRef<HTMLFormElement>(null);

  // --- field state (kept across failed saves) ---------------------------------
  const [name, setName] = useState(product?.name ?? "");
  const [price, setPrice] = useState(product?.price != null ? String(product.price) : "");
  const [originalPrice, setOriginalPrice] = useState(
    product?.original_price != null ? String(product.original_price) : ""
  );
  const [stock, setStock] = useState(product?.stock != null ? String(product.stock) : "");
  const [subcategory, setSubcategory] = useState(product?.subcategory ?? "");
  const [shortDescription, setShortDescription] = useState(product?.short_description ?? "");
  const [longDescription, setLongDescription] = useState(product?.long_description ?? "");
  const [sizingAndFit, setSizingAndFit] = useState(product?.sizing_and_fit ?? "");
  const [materialsAndCare, setMaterialsAndCare] = useState(product?.materials_and_care ?? "");
  const [isFeatured, setIsFeatured] = useState(!!product?.is_featured);
  const [displayOnHomepage, setDisplayOnHomepage] = useState(!!product?.display_on_homepage);
  const [colorSwatches, setColorSwatches] = useState<Array<{ name: string; hex: string }>>(
    Array.isArray(product?.color_swatches) ? product.color_swatches : []
  );

  // sizes (tags)
  const [sizeTags, setSizeTags] = useState<string[]>(
    Array.isArray(product?.sizes) ? product.sizes : []
  );
  const [sizeDraft, setSizeDraft] = useState("");

  // category: existing ones grouped by normalized key so "T Shirts"/"t-shirts" show once
  const categoryOptions = useMemo(() => {
    const map = new Map<string, string>();
    const add = (raw?: string | null) => {
      const key = normalizeCategory(raw);
      if (key && !map.has(key)) map.set(key, (raw as string).trim());
    };
    categories.forEach(add);
    add(product?.category);
    return Array.from(map, ([key, label]) => ({ key, label }));
  }, [categories, product?.category]);
  const [categoryChoice, setCategoryChoice] = useState(
    product?.category ? normalizeCategory(product.category) : ""
  );
  const [newCategory, setNewCategory] = useState("");

  // images
  const [existingMain, setExistingMain] = useState<string | null>(product?.main_image ?? null);
  const [newMain, setNewMain] = useState<NewImage | null>(null);
  const [existingGallery, setExistingGallery] = useState<string[]>(
    Array.isArray(product?.gallery_images) ? product.gallery_images : []
  );
  const [newGallery, setNewGallery] = useState<NewImage[]>([]);

  // free object URLs on unmount
  const urlsRef = useRef<string[]>([]);
  useEffect(() => {
    const urls = urlsRef.current;
    return () => urls.forEach((u) => URL.revokeObjectURL(u));
  }, []);

  const makeImage = (file: File): NewImage => {
    const url = URL.createObjectURL(file);
    urlsRef.current.push(url);
    return { id: `${file.name}-${url}`, file, url };
  };

  const setError = (field: keyof ProductFieldErrors, message?: string) =>
    setErrors((prev) => ({ ...prev, [field]: message }));

  const onMainChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    try {
      const ready = await prepareImage(f);
      setNewMain(makeImage(ready));
      setError("mainImage", undefined);
    } catch (err: any) {
      setError("mainImage", err.message);
    }
  };

  const onGalleryChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    const room = MAX_GALLERY_IMAGES - existingGallery.length - newGallery.length;
    if (files.length > room) {
      setError("galleryImages", `At most ${MAX_GALLERY_IMAGES} gallery images (room for ${Math.max(room, 0)} more).`);
      files.length = Math.max(room, 0);
    } else {
      setError("galleryImages", undefined);
    }
    const added: NewImage[] = [];
    for (const f of files) {
      try {
        added.push(makeImage(await prepareImage(f)));
      } catch (err: any) {
        setError("galleryImages", `${f.name}: ${err.message}`);
      }
    }
    if (added.length) setNewGallery((prev) => [...prev, ...added]);
  };

  // sizes tag input
  const commitSizes = (text: string) => {
    const parsed = parseSizes(text);
    if (!parsed.length) return;
    setSizeTags((prev) => parseSizes([...prev, ...parsed].join(",")));
  };

  // live hints
  const priceHint = useMemo(() => {
    const r = parseWholeNumber(price, { required: true });
    return r.ok && r.value != null ? `= ৳${r.value.toLocaleString("en-US")}` : "";
  }, [price]);
  const categoryHint =
    categoryChoice === NEW_CATEGORY && newCategory.trim()
      ? `Will be saved as “${normalizeCategory(newCategory)}”`
      : "";

  const focusFirstError = (errs: ProductFieldErrors) => {
    const first = FIELD_ORDER.find((k) => errs[k]);
    if (!first) return;
    const el = document.getElementById(`field-${first}`);
    el?.scrollIntoView({ behavior: "smooth", block: "center" });
    (el as HTMLElement | null)?.focus?.({ preventScroll: true });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isPending) return;

    // Client-side quick checks (server re-validates everything)
    const local: ProductFieldErrors = {};
    const categoryValue = categoryChoice === NEW_CATEGORY ? newCategory : categoryChoice;
    if (!name.trim()) local.name = "Product name is required.";
    if (!normalizeCategory(categoryValue)) local.category = "Please choose or add a category.";
    const p = parseWholeNumber(price, { required: true, label: "Price" });
    if (!p.ok) local.price = p.error;
    const o = parseWholeNumber(originalPrice, { label: "Original price" });
    if (!o.ok) local.originalPrice = o.error;
    const s = parseWholeNumber(stock, { label: "Stock" });
    if (!s.ok) local.stock = s.error;
    if (!newMain && !existingMain) local.mainImage = "A main image is required.";
    if (errors.mainImage && newMain === null && !existingMain) local.mainImage = errors.mainImage;
    if (Object.keys(local).length) {
      setErrors(local);
      focusFirstError(local);
      toast.error("Please fix the highlighted fields.");
      return;
    }

    const fd = new FormData();
    if (product) {
      fd.set("productId", product.id);
      fd.set("currentMainImageUrl", existingMain ?? "");
      fd.set("currentGalleryImageUrls", JSON.stringify(existingGallery));
    }
    fd.set("name", name);
    fd.set("category", categoryValue);
    fd.set("price", price);
    fd.set("originalPrice", originalPrice);
    fd.set("stock", stock);
    fd.set("subcategory", subcategory);
    fd.set("sizes", [...sizeTags, sizeDraft].join(","));
    fd.set("colorSwatches", JSON.stringify(colorSwatches));
    fd.set("shortDescription", shortDescription);
    fd.set("longDescription", longDescription);
    fd.set("sizingAndFit", sizingAndFit);
    fd.set("materialsAndCare", materialsAndCare);
    if (isFeatured) fd.set("isFeatured", "on");
    if (displayOnHomepage) fd.set("displayOnHomepage", "on");
    if (newMain) fd.set("mainImage", newMain.file);
    newGallery.forEach((g) => fd.append("galleryImages", g.file));

    startTransition(async () => {
      try {
        const res = await createOrUpdateProduct(null, fd);
        if (res?.success) {
          toast.success(res.message || "Product saved.");
          router.push("/admin/products");
          return;
        }
        const fe = res?.fieldErrors ?? {};
        setErrors(fe);
        toast.error(res?.error || "Failed to save product.");
        focusFirstError(fe); // form state is untouched on failure
      } catch (err: any) {
        toast.error(
          "Could not reach the server (the upload may be too large). Your form is kept; please try again."
        );
      }
    });
  };

  const selectClass =
    "p-3 bg-white/10 text-foreground border border-white/10 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary font-heading w-full text-base min-h-[44px]";
  const invalid = (k: keyof ProductFieldErrors) => (errors[k] ? "border-red-500" : "");
  const mainPreview = newMain?.url ?? existingMain;

  return (
    <div className="container mx-auto p-4 max-w-3xl">
      <Link href="/admin/products" className="mb-2 inline-flex min-h-[40px] items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft size={16} /> Back to products
      </Link>
      <h1 className="text-2xl font-bold mb-1">{product ? "Edit Product" : "Add New Product"}</h1>
      <p className="text-sm text-muted-foreground mb-4">
        Fields marked <span className="text-red-400">*</span> are required. Everything else is optional.
      </p>

      <form ref={formRef} onSubmit={handleSubmit} noValidate className="space-y-4">
        {/* Basic info */}
        <Section title="Basic info">
          <div>
            <Label htmlFor="field-name">Product name<Req /></Label>
            <AdminInput
              id="field-name"
              value={name}
              onChange={(e: any) => setName(e.target.value)}
              placeholder="e.g., Premium Tailored Formal Pant"
              aria-invalid={!!errors.name}
              className={invalid("name")}
            />
            <FieldError id="field-name" message={errors.name} />
          </div>

          <div>
            <Label htmlFor="field-category">Category<Req /></Label>
            <select
              id="field-category"
              value={categoryChoice}
              onChange={(e) => setCategoryChoice(e.target.value)}
              className={`${selectClass} ${invalid("category")}`}
            >
              <option value="" className="bg-black text-white">Select a category</option>
              {categoryOptions.map((c) => (
                <option key={c.key} value={c.key} className="bg-black text-white">{c.label}</option>
              ))}
              <option value={NEW_CATEGORY} className="bg-black text-white">+ New category…</option>
            </select>
            {categoryChoice === NEW_CATEGORY && (
              <div className="mt-2">
                <AdminInput
                  value={newCategory}
                  onChange={(e: any) => setNewCategory(e.target.value)}
                  placeholder="New category name, e.g. Jackets"
                  aria-label="New category name"
                />
                {categoryHint && <p className="mt-1 text-xs text-muted-foreground">{categoryHint}</p>}
              </div>
            )}
            <FieldError id="field-category" message={errors.category} />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <Label htmlFor="field-price">Price (৳)<Req /></Label>
              <AdminInput
                id="field-price"
                inputMode="decimal"
                value={price}
                onChange={(e: any) => setPrice(e.target.value)}
                placeholder="e.g., 1200"
                aria-invalid={!!errors.price}
                className={invalid("price")}
              />
              {priceHint && <p className="mt-1 text-xs text-muted-foreground">{priceHint}</p>}
              <FieldError id="field-price" message={errors.price} />
            </div>
            <div>
              <Label htmlFor="field-originalPrice">Original price</Label>
              <AdminInput
                id="field-originalPrice"
                inputMode="decimal"
                value={originalPrice}
                onChange={(e: any) => setOriginalPrice(e.target.value)}
                placeholder="optional, shows a discount"
                aria-invalid={!!errors.originalPrice}
                className={invalid("originalPrice")}
              />
              <FieldError id="field-originalPrice" message={errors.originalPrice} />
            </div>
            <div>
              <Label htmlFor="field-stock">Stock</Label>
              <AdminInput
                id="field-stock"
                inputMode="numeric"
                value={stock}
                onChange={(e: any) => setStock(e.target.value)}
                placeholder="0"
                aria-invalid={!!errors.stock}
                className={invalid("stock")}
              />
              <FieldError id="field-stock" message={errors.stock} />
            </div>
          </div>
        </Section>

        {/* Images */}
        <Section title="Images">
          <div>
            <Label htmlFor="field-mainImage">Main image<Req /></Label>
            <div className="flex items-center gap-3">
              {mainPreview ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={mainPreview} alt="Main image preview" className="w-24 h-24 object-cover rounded-lg border border-muted-gold/20" />
              ) : (
                <div className="w-24 h-24 rounded-lg border border-dashed border-muted-gold/30 flex items-center justify-center text-xs text-muted-foreground text-center">
                  No image
                </div>
              )}
              <label
                htmlFor="field-mainImage"
                className="cursor-pointer px-4 min-h-[44px] inline-flex items-center rounded-lg bg-white/10 border border-muted-gold/30 hover:bg-white/20"
              >
                {mainPreview ? "Replace image" : "Choose image"}
              </label>
              <input
                id="field-mainImage"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={onMainChange}
                className="sr-only"
              />
            </div>
            <p className="mt-1 text-xs text-muted-foreground">JPG, PNG or WebP. Large photos are shrunk automatically (max {MAX_IMAGE_BYTES / 1024 / 1024} MB).</p>
            <FieldError id="field-mainImage" message={errors.mainImage} />
          </div>

          <div>
            <Label htmlFor="field-galleryImages">Gallery images (optional)</Label>
            <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
              {existingGallery.map((src) => (
                <div key={src} className="relative aspect-square">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={src} alt="Gallery" className="w-full h-full object-cover rounded-lg border border-muted-gold/20" />
                  <button
                    type="button"
                    aria-label="Remove image"
                    onClick={() => setExistingGallery((g) => g.filter((u) => u !== src))}
                    className="absolute top-1 right-1 w-8 h-8 rounded-full bg-black/70 text-white"
                  >×</button>
                </div>
              ))}
              {newGallery.map((img) => (
                <div key={img.id} className="relative aspect-square">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={img.url} alt="New gallery" className="w-full h-full object-cover rounded-lg border border-green-500/50" />
                  <button
                    type="button"
                    aria-label="Remove image"
                    onClick={() => setNewGallery((g) => g.filter((x) => x.id !== img.id))}
                    className="absolute top-1 right-1 w-8 h-8 rounded-full bg-black/70 text-white"
                  >×</button>
                </div>
              ))}
              <label
                htmlFor="field-galleryImages"
                className="aspect-square cursor-pointer rounded-lg border border-dashed border-muted-gold/30 flex items-center justify-center text-sm text-center hover:bg-white/10"
              >
                + Add images
              </label>
              <input
                id="field-galleryImages"
                type="file"
                multiple
                accept="image/jpeg,image/png,image/webp"
                onChange={onGalleryChange}
                className="sr-only"
              />
            </div>
            <FieldError id="field-galleryImages" message={errors.galleryImages} />
          </div>
        </Section>

        {/* Variants */}
        <Section title="Variants">
          <div>
            <Label htmlFor="field-sizes">Sizes (optional)</Label>
            {sizeTags.length > 0 && (
              <ul className="flex flex-wrap gap-2 mb-2">
                {sizeTags.map((t) => (
                  <li key={t} className="flex items-center gap-1 pl-3 pr-1 py-1 bg-white/10 border border-muted-gold/20 rounded-full text-sm">
                    {t}
                    <button
                      type="button"
                      aria-label={`Remove size ${t}`}
                      onClick={() => setSizeTags((s) => s.filter((x) => x !== t))}
                      className="w-8 h-8 rounded-full text-red-400 hover:bg-red-500/20"
                    >×</button>
                  </li>
                ))}
              </ul>
            )}
            <AdminInput
              id="field-sizes"
              value={sizeDraft}
              onChange={(e: any) => {
                const v: string = e.target.value;
                if (/[,;/\n]/.test(v)) {
                  commitSizes(v);
                  setSizeDraft("");
                } else setSizeDraft(v);
              }}
              onKeyDown={(e: React.KeyboardEvent) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  commitSizes(sizeDraft);
                  setSizeDraft("");
                }
              }}
              onBlur={() => {
                commitSizes(sizeDraft);
                setSizeDraft("");
              }}
              placeholder="Type a size and press Enter, e.g. M, L, 42 cm"
            />
            <p className="mt-1 text-xs text-muted-foreground">Any text works (M, 42, 42 cm). Separate with comma, / or Enter.</p>
            <FieldError id="field-sizes" message={errors.sizes} />
          </div>

          <div id="field-colorSwatches">
            <ColorSwatchManager value={colorSwatches} onChange={setColorSwatches} error={errors.colorSwatches} />
          </div>
        </Section>

        {/* Visibility */}
        <Section title="Visibility">
          <label className="flex items-center gap-3 min-h-[44px] cursor-pointer">
            <input type="checkbox" className="w-5 h-5" checked={isFeatured} onChange={(e) => setIsFeatured(e.target.checked)} />
            <span>Featured product</span>
          </label>
          <label className="flex items-center gap-3 min-h-[44px] cursor-pointer">
            <input type="checkbox" className="w-5 h-5" checked={displayOnHomepage} onChange={(e) => setDisplayOnHomepage(e.target.checked)} />
            <span>Show in homepage &quot;Just for You&quot;</span>
          </label>
        </Section>

        {/* More details */}
        <details className="rounded-2xl border border-white/10 bg-white/5 p-4">
          <summary className="cursor-pointer text-lg font-semibold min-h-[44px] flex items-center">
            More details (optional)
          </summary>
          <div className="space-y-4 mt-4">
            <div>
              <Label htmlFor="subcategory">Subcategory</Label>
              <AdminInput id="subcategory" value={subcategory} onChange={(e: any) => setSubcategory(e.target.value)} placeholder="e.g., Formal, Casual, Slim Fit" />
            </div>
            <div>
              <Label htmlFor="shortDescription">Short description</Label>
              <AdminInput id="shortDescription" value={shortDescription} onChange={(e: any) => setShortDescription(e.target.value)} placeholder="Brief summary" />
            </div>
            <div>
              <Label htmlFor="longDescription">Long description</Label>
              <AdminTextarea id="longDescription" rows={5} value={longDescription} onChange={(e) => setLongDescription(e.target.value)} placeholder="Features, benefits, details…" />
            </div>
            <div>
              <Label htmlFor="sizingAndFit">Sizing and fit</Label>
              <AdminTextarea id="sizingAndFit" rows={4} value={sizingAndFit} onChange={(e) => setSizingAndFit(e.target.value)} placeholder="e.g., Slim fit, true to size." />
            </div>
            <div>
              <Label htmlFor="materialsAndCare">Materials and care</Label>
              <AdminTextarea id="materialsAndCare" rows={4} value={materialsAndCare} onChange={(e) => setMaterialsAndCare(e.target.value)} placeholder="e.g., 100% cotton. Machine wash cold." />
            </div>
          </div>
        </details>

        {/* Sticky save bar: always reachable on phones */}
        <div className="sticky bottom-0 z-20 -mx-4 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] bg-background/95 backdrop-blur border-t border-muted-gold/20">
          <Button
            type="submit"
            disabled={isPending}
            className="w-full min-h-[48px] rounded-lg bg-white text-black hover:bg-white/90 text-base font-semibold"
          >
            {isPending ? "Saving…" : product ? "Save changes" : "Save product"}
          </Button>
        </div>
      </form>
    </div>
  );
};

export default ProductForm;
