import cloudinary from "@/lib/cloudinary";
import { cloudinaryUploadPreset } from "@/lib/env";
import { hasImageSignature, validateImageFile } from "@/lib/productInput";

export interface UploadResult {
  url: string;
  publicId: string;
}

/** Server-side image check: type, size and real file signature. Returns an error message or null. */
export async function checkImage(file: File): Promise<string | null> {
  const basic = validateImageFile(file);
  if (basic) return basic;
  const head = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  if (!hasImageSignature(head)) return "File is not a valid JPG, PNG or WebP image.";
  return null;
}

/** True when the form field holds a real, non-empty file. */
export function isFile(v: unknown): v is File {
  return (
    typeof v === "object" && v !== null &&
    typeof (v as File).arrayBuffer === "function" && (v as File).size > 0
  );
}

/** Validates then uploads one image to Cloudinary. Throws a readable Error if the check fails. */
export async function uploadImageWithId(file: File): Promise<UploadResult> {
  const problem = await checkImage(file);
  if (problem) throw new Error(problem);

  const preset = cloudinaryUploadPreset();
  const options = preset
    ? { upload_preset: preset }
    : { allowed_formats: ["jpg", "png", "webp"] as string[] };

  const buffer = new Uint8Array(await file.arrayBuffer());
  const result: any = await new Promise((resolve, reject) => {
    cloudinary.uploader
      .upload_stream(options, (error, res) => (error ? reject(error) : resolve(res)))
      .end(buffer);
  });
  return { url: result.secure_url, publicId: result.public_id };
}

export async function uploadImage(file: File): Promise<string> {
  return (await uploadImageWithId(file)).url;
}
