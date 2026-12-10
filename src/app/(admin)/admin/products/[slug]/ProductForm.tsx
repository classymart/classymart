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
  normalizeCategory,
  parseSizes,
  parseWholeNumber,
  SIZES_REQUIRED_MESSAGE,
} from "@/lib/productInput";
import { useImageCompression } from "@/hooks/useImageCompression";
import { bannerAdviceBn, describeResultBn, type PresetName } from "@/lib/imageCompress";

interface ProductFormProps {
  product: any | null;
  categories?: Array<{ slug: string; name: string; isActive: boolean }>;
}

const FIELD_ORDER: Array<keyof ProductFieldErrors> = [
  "name", "category", "price", "originalPrice", "stock",
  "mainImage", "galleryImages", "sizes", "colorSwatches",
  "heroDesktopImage", "heroMobileImage", "heroOrder",
];

// Banner art guide (keep in sync with src/components/homepage/hero.module.css).
const HERO_DESKTOP = { ratio: 3, minWidth: 1200, label: "3:1" };
const HERO_MOBILE = { ratio: 4 / 3, minWidth: 720, label: "4:3" };
// Netlify limits request bodies (~6 MB) and function time, so one save may carry at
// most ~4 MB of new photos. Every image is compressed in the browser first (see
// src/lib/imageCompress.ts); this check runs on every save as a safety net.
const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;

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

function BannerField({
  id, label, required, hint, ratioClass, preview, onFile, onRemove, error, advice, summary, disabled,
}: {
  id: string; label: string; required?: boolean; hint: string; ratioClass: string;
  preview: string | null; onFile: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onRemove?: () => void; error?: string; advice?: string; summary?: string; disabled?: boolean;
}) {
  return (
    <div>
      <Label htmlFor={id}>{label}{required ? <Req /> : null}</Label>
      <div className="mt-1 flex flex-wrap items-center gap-3">
        {preview ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={preview} alt={`${label} preview`} className={`${ratioClass} rounded-lg border border-white/10 object-cover`} />
        ) : (
          <div className={`${ratioClass} rounded-lg border border-dashed border-muted-gold/30 flex items-center justify-center text-xs text-muted-foreground`}>
            No banner
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          <label
            htmlFor={id}
            className="cursor-pointer px-4 min-h-[44px] inline-flex items-center rounded-lg bg-white/10 border border-muted-gold/30 hover:bg-white/20"
          >
            {preview ? "Replace banner" : "Choose banner"}
          </label>
          {onRemove && preview ? (
            <button type="button" onClick={onRemove} className="px-4 min-h-[44px] rounded-lg border border-white/10 hover:bg-white/10">
              Remove
            </button>
          ) : null}
        </div>
        <input id={id} type="file" accept="image/jpeg,image/png,image/webp" onChange={onFile} disabled={disabled} className="sr-only" />
      </div>
      <p className="mt-1 text-xs text-muted-foreground">{hint}</p>
      {summary ? <p className="mt-1 text-xs text-green-400">{summary}</p> : null}
      {advice ? <p className="mt-1 text-xs text-amber-400">{advice}</p> : null}
      <FieldError id={id} message={error} />
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-white/10 bg-white/5 p-4 space-y-4">
      <h2 className="text-lg font-semibold">{title}</h2>
      {children}
    </section>
  );
}

interface NewImage { id: string; file: File; url: string; summary?: string }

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
  const [isHero, setIsHero] = useState(!!product?.is_hero);
  const [heroOrder, setHeroOrder] = useState(
    product?.hero_order != null ? String(product.hero_order) : ""
  );
  const [existingHeroDesktop, setExistingHeroDesktop] = useState<string | null>(product?.hero_image_desktop ?? null);
  const [existingHeroMobile, setExistingHeroMobile] = useState<string | null>(product?.hero_image_mobile ?? null);
  const [newHeroDesktop, setNewHeroDesktop] = useState<NewImage | null>(null);
  const [newHeroMobile, setNewHeroMobile] = useState<NewImage | null>(null);
  const [removeHeroMobile, setRemoveHeroMobile] = useState(false);
  const [heroAdvice, setHeroAdvice] = useState<{ desktop?: string; mobile?: string }>({});
  const [colorSwatches, setColorSwatches] = useState<Array<{ name: string; hex: string }>>(
    Array.isArray(product?.color_swatches) ? product.color_swatches : []
  );

  // sizes (tags)
  const [sizeTags, setSizeTags] = useState<string[]>(
    Array.isArray(product?.sizes) ? product.sizes : []
  );
  const [sizeDraft, setSizeDraft] = useState("");

  // category: chosen from the categories list only (no free text). Manage the list
  // under Admin > Categories.
  // Preselect only an EXACT match with a category in the list. An old value such as
  // "Panjabi" or "T-Shirts" that is not in the list leaves the dropdown empty, so the
  // maintainer must choose one (never silently the first).
  const storedCategory: string = product?.category ?? "";
  const storedCategoryValid = categories.some((c) => c.slug === storedCategory);
  const [categoryChoice, setCategoryChoice] = useState(storedCategoryValid ? storedCategory : "");
  const categoryOptions = useMemo(
    () => categories.filter((c) => c.isActive || c.slug === categoryChoice),
    [categories, categoryChoice]
  );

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

  const makeImage = (file: File, summary?: string): NewImage => {
    const url = URL.createObjectURL(file);
    urlsRef.current.push(url);
    return { id: `${file.name}-${url}`, file, url, summary };
  };

  const setError = (field: keyof ProductFieldErrors, message?: string) =>
    setErrors((prev) => ({ ...prev, [field]: message }));

  // Every picked photo is compressed in the browser first, one at a time.
  // `compressing` disables the save button and the file inputs meanwhile.
  const { busy: compressing, run: compress } = useImageCompression();
  const [progress, setProgress] = useState<string | null>(null);

  const onMainChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    setProgress("ছবি ছোট করা হচ্ছে…");
    const out = await compress(f, "product");
    setProgress(null);
    if (!out.ok) return setError("mainImage", out.error);
    setNewMain(makeImage(out.result.file, describeResultBn(out.result)));
    setError("mainImage", undefined);
  };

  const onHeroBannerChange =
    (kind: "desktop" | "mobile") => async (e: React.ChangeEvent<HTMLInputElement>) => {
      const f = e.target.files?.[0];
      e.target.value = "";
      if (!f) return;
      const field = kind === "desktop" ? "heroDesktopImage" : "heroMobileImage";
      const preset: PresetName = kind === "desktop" ? "heroDesktop" : "heroMobile";
      setProgress("ব্যানার ছোট করা হচ্ছে…");
      const out = await compress(f, preset);
      setProgress(null);
      if (!out.ok) return setError(field, out.error);
      // Shape and size warnings are checked on the compressed result (same shape as the original).
      const advice = bannerAdviceBn(out.result, kind === "desktop" ? HERO_DESKTOP : HERO_MOBILE);
      const img = makeImage(out.result.file, describeResultBn(out.result));
      if (kind === "desktop") setNewHeroDesktop(img);
      else {
        setNewHeroMobile(img);
        setRemoveHeroMobile(false);
      }
      setHeroAdvice((prev) => ({ ...prev, [kind]: advice }));
      setError(field, undefined);
    };

  const onGalleryChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    const room = MAX_GALLERY_IMAGES - existingGallery.length - newGallery.length;
    if (files.length > room) {
      setError("galleryImages", `সর্বোচ্চ ${MAX_GALLERY_IMAGES}টি গ্যালারি ছবি (আর ${Math.max(room, 0)}টি দেওয়া যাবে)।`);
      files.length = Math.max(room, 0);
    } else {
      setError("galleryImages", undefined);
    }
    for (let i = 0; i < files.length; i++) {
      const f = files[i];
      setProgress(`ছবি ছোট করা হচ্ছে… (${i + 1}/${files.length})`);
      const out = await compress(f, "product"); // sequential on purpose: low memory on phones
      if (!out.ok) {
        setError("galleryImages", `${f.name}: ${out.error}`);
        continue;
      }
      const img = makeImage(out.result.file, describeResultBn(out.result));
      setNewGallery((prev) => [...prev, img]);
    }
    setProgress(null);
  };

  // sizes tag input
  const commitSizes = (text: string) => {
    const parsed = parseSizes(text);
    if (!parsed.length) return;
    setSizeTags((prev) => parseSizes([...prev, ...parsed].join(",")));
  };

  // live hints
  const stockIsZero = (() => {
    const r = parseWholeNumber(stock, { label: "Stock" });
    return r.ok && (r.value ?? 0) <= 0;
  })();

  const priceHint = useMemo(() => {
    const r = parseWholeNumber(price, { required: true });
    return r.ok && r.value != null ? `= ৳${r.value.toLocaleString("en-US")}` : "";
  }, [price]);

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
    if (compressing) {
      toast.error("ছবি ছোট করা শেষ হওয়া পর্যন্ত অপেক্ষা করুন।");
      return;
    }

    // Client-side quick checks (server re-validates everything)
    const local: ProductFieldErrors = {};
    const categoryValue = categoryChoice;
    if (!name.trim()) local.name = "Product name is required.";
    if (!categoryValue) local.category = "Please choose a category from the list.";
    if (parseSizes([...sizeTags, sizeDraft].join(",")).length === 0) local.sizes = SIZES_REQUIRED_MESSAGE;
    const p = parseWholeNumber(price, { required: true, label: "Price" });
    if (!p.ok) local.price = p.error;
    const o = parseWholeNumber(originalPrice, { label: "Original price" });
    if (!o.ok) local.originalPrice = o.error;
    const s = parseWholeNumber(stock, { label: "Stock" });
    if (!s.ok) local.stock = s.error;
    if (!newMain && !existingMain) local.mainImage = "A main image is required.";
    if (isHero) {
      if (!newHeroDesktop && !existingHeroDesktop) {
        local.heroDesktopImage = "Hero needs a desktop banner. Upload one or untick Hero.";
      }
      const ho = heroOrder.trim();
      if (ho && !(/^\d+$/.test(ho) && Number(ho) >= 1 && Number(ho) <= 99)) {
        local.heroOrder = "Position must be a whole number from 1 to 99.";
      }
    }
    // Total size of the NEW photos in this save (every save, not only Hero).
    // Banner files are sent whenever picked, Hero ticked or not.
    const bannerBytes = (newHeroDesktop?.file.size ?? 0) + (newHeroMobile?.file.size ?? 0);
    let sizeMsg: string | null = null;
    const totalUploadBytes =
      bannerBytes + (newMain?.file.size ?? 0) + newGallery.reduce((n, g) => n + g.file.size, 0);
    if (totalUploadBytes > MAX_UPLOAD_BYTES) {
      const mb = (n: number) => (n / (1024 * 1024)).toFixed(1);
      sizeMsg =
        `Too many photos for one save (${mb(totalUploadBytes)} MB, limit ${mb(MAX_UPLOAD_BYTES)} MB). ` +
        "Upload fewer photos at once: save with some of them, then edit the product to add the rest.";
      if (newGallery.length > 0) local.galleryImages = sizeMsg;
      else if (bannerBytes > 0) local.heroDesktopImage = sizeMsg;
      else local.mainImage = sizeMsg;
    }
    if (errors.mainImage && newMain === null && !existingMain) local.mainImage = errors.mainImage;
    if (Object.keys(local).length) {
      setErrors(local);
      focusFirstError(local);
      toast.error(sizeMsg ?? "Please fix the highlighted fields.");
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
    if (isHero) {
      fd.set("isHero", "on");
      fd.set("heroOrder", heroOrder);
    }
    if (product) {
      fd.set("currentHeroDesktopUrl", existingHeroDesktop ?? "");
      fd.set("currentHeroMobileUrl", existingHeroMobile ?? "");
    }
    if (removeHeroMobile) fd.set("removeHeroMobile", "1");
    if (newHeroDesktop) fd.set("heroDesktopImage", newHeroDesktop.file);
    if (newHeroMobile) fd.set("heroMobileImage", newHeroMobile.file);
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
              <option value="" className="bg-black text-white">Choose a category</option>
              {categoryOptions.map((c) => (
                <option key={c.slug} value={c.slug} className="bg-black text-white">
                  {c.name}{c.isActive ? "" : " (hidden)"}
                </option>
              ))}
            </select>
            {storedCategory && !storedCategoryValid && (
              <p className="mt-1 text-xs text-amber-400">
                This product&apos;s old category &ldquo;{storedCategory}&rdquo; is not in the list. Choose a category, then Save.
              </p>
            )}
            <p className="mt-1 text-xs text-muted-foreground">
              Need a new category? Add it under{" "}
              <a href="/admin/categories" className="underline" target="_blank" rel="noreferrer">Categories</a> first.
            </p>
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
                disabled={compressing}
                className="sr-only"
              />
            </div>
            <p className="mt-1 text-xs text-muted-foreground">JPG, PNG or WebP. ফোনের বড় ছবি দিলেও চলবে, নিজে থেকেই ছোট হয়ে যাবে।</p>
            {newMain?.summary ? <p className="mt-1 text-xs text-green-400">{newMain.summary}</p> : null}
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
                  {img.summary ? (
                    <span className="absolute inset-x-0 bottom-0 rounded-b-lg bg-black/70 px-1 py-0.5 text-center text-[10px] leading-tight text-green-300">
                      {img.summary}
                    </span>
                  ) : null}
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
                disabled={compressing}
                className="sr-only"
              />
            </div>
            <FieldError id="field-galleryImages" message={errors.galleryImages} />
          </div>
          {progress ? (
            <p role="status" aria-live="polite" className="flex items-center gap-2 text-sm text-muted-foreground">
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" aria-hidden />
              {progress}
            </p>
          ) : null}
        </Section>

        {/* Variants */}
        <Section title="Variants">
          <div>
            <Label htmlFor="field-sizes">Sizes<Req /></Label>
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
              aria-invalid={!!errors.sizes}
              className={invalid("sizes")}
            />
            <p className="mt-1 text-xs text-muted-foreground">
              At least one size is needed: customers must pick a size to order. Any text works (M, 42, 42 cm, Free size). Separate with comma, / or Enter.
            </p>
            <FieldError id="field-sizes" message={errors.sizes} />
          </div>

          <div id="field-colorSwatches">
            <ColorSwatchManager value={colorSwatches} onChange={setColorSwatches} error={errors.colorSwatches} />
          </div>
        </Section>

        {/* Homepage placement */}
        <Section title="Homepage placement">
          <p className="text-sm text-muted-foreground">
            Choose where this product appears on the homepage. Products with stock 0 are never shown in the Hero or Featured strip.
          </p>

          {(isHero || isFeatured) && stockIsZero ? (
            <p role="status" className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-300">
              Stock is 0, so this product won&apos;t appear in the Hero or Featured strip until stock is added.
            </p>
          ) : null}

          {/* Hero */}
          <div className="rounded-xl border border-white/10 p-3 space-y-3">
            <label className="flex items-start gap-3 min-h-[44px] cursor-pointer">
              <input type="checkbox" className="mt-1 w-5 h-5" checked={isHero} onChange={(e) => setIsHero(e.target.checked)} />
              <span>
                <span className="font-medium">Hero banner (top of the homepage)</span>
                <span className="block text-xs text-muted-foreground">
                  A full-width image banner. Clicking it opens this product. Price and name are not drawn on the banner, so put them in the image.
                </span>
              </span>
            </label>

            {isHero && (
              <div className="space-y-4 pl-0 sm:pl-8">
                <BannerField
                  id="field-heroDesktopImage"
                  label="Desktop banner"
                  required
                  ratioClass="h-16 aspect-[3/1]"
                  hint="1920 × 640 px (3:1) · JPG or WebP. বড় হলে নিজে থেকেই ছোট হবে। Keep the product and any text in the middle 80%."
                  preview={newHeroDesktop?.url ?? existingHeroDesktop}
                  onFile={onHeroBannerChange("desktop")}
                  error={errors.heroDesktopImage}
                  advice={heroAdvice.desktop}
                  summary={newHeroDesktop?.summary}
                  disabled={compressing}
                />
                <BannerField
                  id="field-heroMobileImage"
                  label="Mobile banner (recommended)"
                  ratioClass="h-20 aspect-[4/3]"
                  hint="1080 × 810 px (4:3) · JPG or WebP. বড় হলে নিজে থেকেই ছোট হবে। Without it, phones show the desktop banner cropped."
                  preview={removeHeroMobile ? null : newHeroMobile?.url ?? existingHeroMobile}
                  onFile={onHeroBannerChange("mobile")}
                  onRemove={() => {
                    setNewHeroMobile(null);
                    setRemoveHeroMobile(true);
                    setHeroAdvice((prev) => ({ ...prev, mobile: undefined }));
                  }}
                  error={errors.heroMobileImage}
                  advice={heroAdvice.mobile}
                  summary={newHeroMobile?.summary}
                  disabled={compressing}
                />
                <div>
                  <Label htmlFor="field-heroOrder">Position</Label>
                  <AdminInput
                    id="field-heroOrder"
                    inputMode="numeric"
                    value={heroOrder}
                    onChange={(e: any) => setHeroOrder(e.target.value)}
                    placeholder="1 = first. Leave empty to go last."
                    aria-invalid={!!errors.heroOrder}
                    className={`max-w-[14rem] ${invalid("heroOrder")}`}
                  />
                  <FieldError id="field-heroOrder" message={errors.heroOrder} />
                </div>
              </div>
            )}
          </div>

          {/* Featured */}
          <label className="flex items-start gap-3 min-h-[44px] cursor-pointer rounded-xl border border-white/10 p-3">
            <input type="checkbox" className="mt-1 w-5 h-5" checked={isFeatured} onChange={(e) => setIsFeatured(e.target.checked)} />
            <span>
              <span className="font-medium">Featured strip (just under the hero)</span>
              <span className="block text-xs text-muted-foreground">
                Shows this product in the scrolling Featured strip, up to 12 products. A product that is in the hero is not repeated there.
              </span>
            </span>
          </label>

          <p className="text-xs text-muted-foreground">
            The &quot;Just For You&quot; list at the bottom of the homepage fills itself: every product that is in stock appears there, newest first.
          </p>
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
            disabled={isPending || compressing}
            aria-busy={compressing}
            className="w-full min-h-[48px] rounded-lg bg-white text-black hover:bg-white/90 text-base font-semibold"
          >
            {isPending ? "Saving…" : compressing ? "ছবি ছোট করা হচ্ছে…" : product ? "Save changes" : "Save product"}
          </Button>
        </div>
      </form>
    </div>
  );
};

export default ProductForm;
