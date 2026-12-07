import type { Metadata } from 'next';

export const revalidate = 60; // ISR: Revalidate every 60 seconds

const siteUrl = 'https://classymart2024.com';

export const metadata: Metadata = {
  title: 'Classy Mart | Premium Men\'s Fashion & Clothing in Bangladesh',
  description: 'Discover authentic, premium quality men\'s clothing at Classy Mart. Shop the latest collection of shirts, t-shirts, pants, jackets, and Panjabis online in Bangladesh. Cash on delivery available.',
  openGraph: {
    title: 'Classy Mart | Premium Men\'s Fashion & Clothing in Bangladesh',
    description: 'The new standard for men\'s fashion in Bangladesh. Shop our latest collection of premium apparel.',
    images: [
      {
        url: `${siteUrl}/logo.png`, // Absolute URL
        width: 1200,
        height: 630,
        alt: 'Classy Mart Logo',
      },
    ],
    type: 'website',
    url: siteUrl,
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Classy Mart | Premium Men\'s Fashion & Clothing in Bangladesh',
    description: 'The new standard for men\'s fashion in Bangladesh. Shop our latest collection of premium apparel.',
    images: [`${siteUrl}/Screenshot 2025-10-17 115959.png`], // Absolute URL
  },
};

import { Suspense } from 'react';
import { getActiveCategories, getFeaturedSectionProducts, getHeroProducts, getHomeProducts } from '@/lib/catalog';
import { FeaturedProductsSection } from '@/components/homepage/FeaturedProductsSection';
import { HeroSection } from '@/components/homepage/HeroSection';
import { JustForYouSection } from '@/components/homepage/JustForYouSection';
import { CategoryPillLinks } from '@/components/shared/CategoryPillLinks';
import { HomepageSkeleton } from '@/components/skeletons/HomepageSkeleton';

async function HomeContent() {
  // Data is fetched ONCE on the server when the page is requested
  // Hero first (its ids are excluded from the sections below), still in parallel
  // with every other query.
  const heroPromise = getHeroProducts();
  const featuredPromise = heroPromise.then((hero) =>
    getFeaturedSectionProducts(hero.map((h) => h.id), 12)
  );

  const [heroSlides, featuredProducts, homeProducts, categories] = await Promise.all([
    heroPromise,
    featuredPromise,
    getHomeProducts(null), // Just For You: all in-stock products, newest first
    getActiveCategories(),
  ]);

  // Order: hero, category pills, Featured strip, Just For You (+ big button), footer.
  return (
    <>
      <HeroSection slides={heroSlides} />
      <div className="mx-auto max-w-[1680px] pt-4 lg:px-6 lg:pt-5">
        <CategoryPillLinks categories={categories} seeAll />
      </div>
      <FeaturedProductsSection products={featuredProducts} />
      <JustForYouSection
        initialProducts={homeProducts}
        categories={categories.map((c) => ({ slug: c.slug, name: c.name }))}
      />
    </>
  );
}

export default function Home() {
  return (
    <main>
      <Suspense fallback={<HomepageSkeleton />}>
        <HomeContent />
      </Suspense>
    </main>
  );
}
