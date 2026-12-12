import type { Metadata } from 'next';

export const revalidate = 300; // ISR: rebuilt at most every 5 minutes, or on an admin save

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

  // Order: hero, Featured strip, Just For You (with its category pills + big button), footer.
  return (
    <>
      <HeroSection slides={heroSlides} />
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
