import type { Metadata } from 'next';

export const revalidate = 60; // ISR: Revalidate every 60 seconds

// Title, description and the share image come from the root layout and
// opengraph-image; only the canonical is set here.
export const metadata: Metadata = {
  alternates: { canonical: '/' },
};

import { Suspense } from 'react';
import { JsonLd } from '@/components/seo/JsonLd';
import { organizationJsonLd, websiteJsonLd } from '@/lib/seo';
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
      <JsonLd data={organizationJsonLd()} />
      <JsonLd data={websiteJsonLd()} />
      <Suspense fallback={<HomepageSkeleton />}>
        <HomeContent />
      </Suspense>
    </main>
  );
}
