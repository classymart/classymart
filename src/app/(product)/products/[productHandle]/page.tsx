import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getActiveCategories, getProductForPage } from '@/lib/catalog';
import { DEFAULT_PLACEHOLDER_IMAGE } from '@/lib/utils';
import { ProductPageClient } from '@/components/products/ProductPageClient';
import { JsonLd } from '@/components/seo/JsonLd';
import { breadcrumbJsonLd, DEFAULT_OG_IMAGE, DEFAULT_TWITTER_IMAGE, ogImageUrl, productJsonLd, truncateAtWord } from '@/lib/seo';

// ISR: served from the CDN, rebuilt at most every 5 minutes or right after an
// admin save.
export const revalidate = 300;

// Nothing is prerendered at build time; each product page is generated on its
// first visit and then cached. Without this the route renders on every request.
export function generateStaticParams() {
  return [];
}

interface ProductPageProps {
  params: {
    productHandle: string;
  };
}

function productDescription(product: NonNullable<Awaited<ReturnType<typeof getProductForPage>>>): string {
  const text = product.shortDescription || product.longDescription || '';
  return truncateAtWord(text, 160) || `${product.name} - ৳${product.price} at Classy Mart.`;
}

export async function generateMetadata({ params }: ProductPageProps): Promise<Metadata> {
  const product = await getProductForPage(params.productHandle);

  if (!product) {
    return {
      title: 'Product Not Found',
      robots: { index: false },
    };
  }

  const description = productDescription(product);
  // The placeholder is not a real product photo; fall back to the site default instead.
  const ogImage =
    product.images.main && product.images.main !== DEFAULT_PLACEHOLDER_IMAGE
      ? ogImageUrl(product.images.main)
      : null;
  const image = ogImage ? [{ url: ogImage, width: 1200, height: 630, alt: product.name }] : undefined;

  return {
    title: product.name,
    description,
    openGraph: {
      title: product.name,
      description,
      siteName: 'Classy Mart',
      locale: 'en_BD',
      type: 'website',
      images: image ?? DEFAULT_OG_IMAGE,
    },
    twitter: {
      card: 'summary_large_image',
      title: product.name,
      description,
      images: ogImage ? [ogImage] : DEFAULT_TWITTER_IMAGE,
    },
    alternates: {
      canonical: `/products/${product.slug}`,
    },
    other: {
      'product:price:amount': String(product.price),
      'product:price:currency': 'BDT',
      'product:availability': product.stock > 0 ? 'in stock' : 'out of stock',
    },
  };
}

export default async function ProductPage({ params }: ProductPageProps) {
  const product = await getProductForPage(params.productHandle);

  if (!product) {
    notFound();
  }

  // Link the category crumb only when it resolves to an active category.
  const categories = await getActiveCategories();
  const category = categories.find(
    (c) => c.slug === product.category || c.rawValues?.includes(product.category)
  );
  const crumbs = [
    { name: 'Home', path: '/' },
    ...(category ? [{ name: category.name, path: `/collections/${category.slug}` }] : []),
    { name: product.name, path: `/products/${product.slug}` },
  ];

  return (
    <>
      <JsonLd
        data={productJsonLd({
          id: product.id,
          name: product.name,
          slug: product.slug,
          description: productDescription(product),
          price: product.price,
          stock: product.stock,
          images: [product.images.main, ...product.images.gallery].filter((u) => u && u !== DEFAULT_PLACEHOLDER_IMAGE),
        })}
      />
      <JsonLd data={breadcrumbJsonLd(crumbs)} />
      <ProductPageClient product={product} />
    </>
  );
}
