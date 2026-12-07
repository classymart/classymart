import { MetadataRoute } from 'next';
import { getActiveCategories, getAllProducts } from '@/lib/catalog';
import { absoluteUrl } from '@/lib/siteUrl';

// Regenerate at most hourly instead of querying the database on every request.
export const revalidate = 3600;

const STATIC_PATHS = [
  '/',
  '/collections/all',
  '/story',
  '/contact',
  '/privacy-policy',
  '/terms-of-service',
];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [categories, products] = await Promise.all([
    getActiveCategories().catch(() => []),
    getAllProducts().catch(() => []),
  ]);

  // No lastModified: we do not track a reliable per-page change date, and a
  // "now" timestamp on every URL would be untrue.
  const paths = [
    ...STATIC_PATHS,
    ...categories.map((c) => `/collections/${c.slug}`),
    ...products.filter((p) => p.slug).map((p) => `/products/${p.slug}`),
  ];

  return [...new Set(paths)].map((path) => ({ url: absoluteUrl(path) }));
}
