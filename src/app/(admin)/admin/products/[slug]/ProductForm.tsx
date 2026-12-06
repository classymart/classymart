"use client";

import { useFormState } from "react-dom";
import { createOrUpdateProduct } from "@/actions/productActions";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { Label } from "@/components/ui/label";
import { AdminTextarea } from "@/components/admin/AdminTextarea";
import Image from "next/image";
import { useEffect, useState } from "react";
import { AdminInput } from "@/components/admin/AdminInput";
import { ColorSwatchManager } from "@/components/admin/ColorSwatchManager";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { sanitizeImageUrl } from "@/lib/utils";

interface ProductFormProps {
  product: any | null;
}

const initialState = {
  error: undefined,
  success: false,
  message: "",
};

const ProductForm: React.FC<ProductFormProps> = ({ product }) => {
  const [state, formAction] = useFormState(createOrUpdateProduct, initialState);
  const router = useRouter();

  const [mainImagePreview, setMainImagePreview] = useState<string | null>(null);
  const [galleryPreviews, setGalleryPreviews] = useState<string[]>([]);
  const [colorSwatches, setColorSwatches] = useState<Array<{ name: string; hex: string }>>([]);

  useEffect(() => {
    if (state?.success) {
      toast.success(state.message);
      router.push("/admin/products");
    }
    if (state?.error) {
      toast.error(state.error);
    }
  }, [state, router]);

  useEffect(() => {
    if (product) {
      // product is the flat products row (snake_case columns)
      if (product.main_image) {
        setMainImagePreview(product.main_image as string);
      }
      if (Array.isArray(product.gallery_images)) {
        setGalleryPreviews(product.gallery_images as string[]);
      }
      if (Array.isArray(product.color_swatches)) {
        setColorSwatches(product.color_swatches);
      }
    } else {
      setMainImagePreview(null);
      setGalleryPreviews([]);
      setColorSwatches([]);
    }
  }, [product]);

  const handleMainImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setMainImagePreview(URL.createObjectURL(file));
    }
  };

  const handleGalleryImagesChange = (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const files = e.target.files;
    if (files) {
      const urls = Array.from(files).map((file) => URL.createObjectURL(file));
      setGalleryPreviews(urls);
    }
  };

  return (
    <div className="container mx-auto p-4">
      <h1 className="text-2xl font-bold mb-4">
        {product ? "Edit Product" : "Add New Product"}
      </h1>
      <form
        key={product?.id || "new-product"}
        action={formAction}
        className="space-y-4"
      >
        {product && (
          <input type="hidden" name="productId" value={product.id} />
        )}
        {product && (
          <input
            type="hidden"
            name="currentGalleryImageUrls"
            value={JSON.stringify(product.gallery_images ?? [])}
          />
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <Label htmlFor="name">Product Name</Label>
            <AdminInput
              id="name"
              name="name"
              placeholder="e.g., Premium Tailored Formal Pant"
              defaultValue={product?.name || ""}
              required
            />
          </div>
          <div>
            <Label htmlFor="price">Price</Label>
            <AdminInput
              id="price"
              name="price"
              type="number"
              step="1"
              min="0"
              placeholder="e.g., 1200"
              defaultValue={product?.price?.toString() || ""}
              required
            />
          </div>
          <div>
            <Label htmlFor="originalPrice">Original Price</Label>
            <AdminInput
              id="originalPrice"
              name="originalPrice"
              type="number"
              step="1"
              min="0"
              placeholder="e.g., 1500 (for showing discount)"
              defaultValue={product?.original_price?.toString() || ""}
            />
          </div>
          <div>
            <Label htmlFor="category">Category</Label>
            <select
              id="category"
              name="category"
              defaultValue={product?.category || ""}
              required
              className="p-3 bg-white/10 text-foreground border border-muted-gold/20 rounded-lg backdrop-blur-sm focus:outline-none focus:ring-2 focus:ring-primary font-heading w-full text-sm"
            >
              <option value="" className="bg-black text-white">Select a category</option>
              <option value="t-shirts" className="bg-black text-white">T-Shirts</option>
              <option value="shirts" className="bg-black text-white">Shirts</option>
              <option value="pants" className="bg-black text-white">Pants</option>
              <option value="panjabis" className="bg-black text-white">Panjabis</option>
            </select>
          </div>
          <div>
            <Label htmlFor="subcategory">Subcategory</Label>
            <AdminInput
              id="subcategory"
              name="subcategory"
              placeholder="e.g., Formal, Casual, Slim Fit"
              defaultValue={product?.subcategory || ""}
            />
          </div>
          <div>
            <Label htmlFor="stock">Stock</Label>
            <AdminInput
              id="stock"
              name="stock"
              type="number"
              step="1"
              min="0"
              placeholder="e.g., 100"
              defaultValue={product?.stock?.toString() || ""}
              required
            />
          </div>
          <div>
            <Label htmlFor="sizes">Sizes (comma-separated)</Label>
            <AdminInput
              id="sizes"
              name="sizes"
              placeholder="e.g., M, L, XL, XXL"
              defaultValue={product?.sizes?.join(", ") || ""}
            />
          </div>

          <div className="md:col-span-2">
            <ColorSwatchManager
              value={colorSwatches}
              onChange={setColorSwatches}
            />
            <input
              type="hidden"
              name="colorSwatches"
              value={JSON.stringify(colorSwatches)}
            />
          </div>
          <div className="md:col-span-2">
            <Label htmlFor="shortDescription">Short Description</Label>
            <AdminInput
              id="shortDescription"
              name="shortDescription"
              placeholder="Brief summary (max 256 characters)"
              defaultValue={product?.short_description || ""}
            />
          </div>
          <div className="mb-4">
            <Label htmlFor="longDescription">Long Description</Label>
            <AdminTextarea
              id="longDescription"
              name="longDescription"
              placeholder="Detailed product description including features, benefits, and unique selling points..."
              defaultValue={product?.long_description || ""}
              rows={5}
            />
          </div>
          <div className="mb-4">
            <Label htmlFor="sizingAndFit">Sizing And Fit</Label>
            <AdminTextarea
              id="sizingAndFit"
              name="sizingAndFit"
              placeholder="e.g., Slim fit, true to size."
              defaultValue={product?.sizing_and_fit || ""}
              rows={5}
            />
          </div>
          <div className="mb-4">
            <Label htmlFor="materialsAndCare">Materials And Care</Label>
            <AdminTextarea
              id="materialsAndCare"
              name="materialsAndCare"
              placeholder="e.g., 100% Premium Cotton. Machine wash cold. Tumble dry low."
              defaultValue={product?.materials_and_care || ""}
              rows={5}
            />
          </div>
          <div>
            <Label htmlFor="mainImage">Main Image</Label>
            <AdminInput
              id="mainImage"
              name="mainImage"
              type="file"
              onChange={handleMainImageChange}
            />
            {mainImagePreview && (
              <div className="mt-2">
                <Image
                  src={sanitizeImageUrl(mainImagePreview, undefined, { allowBlob: true })}
                  alt="Main image preview"
                  width={100}
                  height={100}
                />
                <input
                  type="hidden"
                  name="currentMainImageUrl"
                  value={product?.main_image || ""}
                />
              </div>
            )}
          </div>
          <div>
            <Label htmlFor="galleryImages">Gallery Images</Label>
            <AdminInput
              id="galleryImages"
              name="galleryImages"
              type="file"
              multiple
              onChange={handleGalleryImagesChange}
            />
            {galleryPreviews.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-2">
                {galleryPreviews.map((src, index) => (
                  <Image
                    key={index}
                    src={sanitizeImageUrl(src, undefined, { allowBlob: true })}
                    alt={`Gallery image ${index + 1}`}
                    width={100}
                    height={100}
                  />
                ))}
              </div>
            )}
            <div className="flex items-center mt-4">
              <Label htmlFor="isFeatured" className="mr-2">
                Is Featured?
              </Label>
              <AdminInput
                id="isFeatured"
                name="isFeatured"
                type="checkbox"
                defaultChecked={product?.is_featured || false}
              />
            </div>
            <div className="flex items-center mt-4">
              <Label htmlFor="displayOnHomepage" className="mr-2">
                Display on Homepage &quot;Just for You&quot; section?
              </Label>
              <AdminInput
                id="displayOnHomepage"
                name="displayOnHomepage"
                type="checkbox"
                defaultChecked={product?.display_on_homepage || false}
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="col-span-1">
              <Label htmlFor="rating">Rating</Label>
              <AdminInput
                id="rating"
                name="rating"
                type="number"
                step="0.1"
                placeholder="e.g., 4.5"
                defaultValue={product?.rating?.toString() || ""}
              />
            </div>
            <div className="col-span-1">
              <Label htmlFor="reviewCount">Review Count</Label>
              <AdminInput
                id="reviewCount"
                name="reviewCount"
                type="number"
                step="1"
                min="0"
                placeholder="e.g., 100"
                defaultValue={product?.review_count?.toString() || ""}
              />
            </div>
          </div>
        </div>

        <SubmitButton className="bg-green-500 text-black hover:bg-green-600">
          Save Product
        </SubmitButton>
      </form>
    </div>
  );
};

export default ProductForm;
