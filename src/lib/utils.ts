import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export const mapStatusToCustomerFriendlyText = (status: string): string => {
  if (status === 'pending') {
    return 'Awaiting Confirmation';
  }
  // Capitalize other statuses for a cleaner look
  return status.charAt(0).toUpperCase() + status.slice(1);
};

export const ALLOWED_IMAGE_HOSTS = [
  "images.ctfassets.net",
  "res.cloudinary.com",
  "aura-perfume.vercel.app",
] as const;

export const DEFAULT_PLACEHOLDER_IMAGE = "/images/placeholder.png";

export const isAllowedImageUrl = (
  url?: string | null,
  options?: { allowBlob?: boolean }
): boolean => {
  if (!url || typeof url !== "string") {
    return false;
  }

  const trimmed = url.trim();
  if (!trimmed) {
    return false;
  }

  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) {
    return true;
  }

  if (options?.allowBlob && (trimmed.startsWith("blob:") || trimmed.startsWith("data:"))) {
    return true;
  }

  try {
    const parsed = new URL(trimmed);
    return (
      (parsed.protocol === "https:" || parsed.protocol === "http:") &&
      ALLOWED_IMAGE_HOSTS.includes(parsed.hostname as (typeof ALLOWED_IMAGE_HOSTS)[number])
    );
  } catch {
    return false;
  }
};

export const sanitizeImageUrl = (
  url?: string | null,
  fallback: string = DEFAULT_PLACEHOLDER_IMAGE,
  options?: { allowBlob?: boolean }
): string => {
  if (isAllowedImageUrl(url, options)) {
    return url!.trim();
  }
  return fallback;
};

export const getOptimizedCloudinaryUrl = (
  url: string, 
  options?: { width?: number; quality?: number | 'auto' }
): string => {
  const safeUrl = sanitizeImageUrl(url);

  // Find the '/upload/' part of the URL
  const uploadIndex = safeUrl.indexOf('/upload/');

  if (uploadIndex === -1) {
    // If it's not a standard Cloudinary URL, return it as is
    return safeUrl;
  }

  const width = options?.width;
  const quality = options?.quality ?? 'auto';
  
  // Build transformation string: format auto, quality, and optional width
  let transforms = `f_auto,q_${quality}`;
  if (width) {
    transforms += `,w_${width}`;
  }

  // The part of the URL before the transformations
  const baseUrl = safeUrl.substring(0, uploadIndex + 8); // +8 to include '/upload/'
  // The part of the URL after where the transformations go (the image ID and extension)
  const imageUrlPart = safeUrl.substring(uploadIndex + 8);

  return `${baseUrl}${transforms}/${imageUrlPart}`;
};