// Validates required environment variables and fails with a clear message that
// names the missing variable. Values are never printed.
//
// Each getter references its variable as a literal `process.env.NAME` on
// purpose: Next.js only inlines NEXT_PUBLIC_* variables into browser bundles
// when they are written literally (process.env[name] would be undefined there).

function requireEnv(name: string, value: string | undefined): string {
  if (!value || !value.trim()) {
    throw new Error(`Missing required environment variable: ${name} (see .env.example)`);
  }
  return value;
}

export const supabaseUrl = () =>
  requireEnv("NEXT_PUBLIC_SUPABASE_URL", process.env.NEXT_PUBLIC_SUPABASE_URL);

export const supabaseAnonKey = () =>
  requireEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);

/** Server only. Never import this getter into client components. */
export const supabaseServiceRoleKey = () =>
  requireEnv("SUPABASE_SERVICE_ROLE_KEY", process.env.SUPABASE_SERVICE_ROLE_KEY);

/** Server only. */
/** Optional signed upload preset (see the Cloudinary dashboard steps). Empty = none. */
export const cloudinaryUploadPreset = (): string | undefined =>
  process.env.CLOUDINARY_UPLOAD_PRESET?.trim() || undefined;

export const cloudinaryEnv = () => ({
  cloud_name: requireEnv("CLOUDINARY_CLOUD_NAME", process.env.CLOUDINARY_CLOUD_NAME),
  api_key: requireEnv("CLOUDINARY_API_KEY", process.env.CLOUDINARY_API_KEY),
  api_secret: requireEnv("CLOUDINARY_API_SECRET", process.env.CLOUDINARY_API_SECRET),
});
