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
import { getFeaturedSectionProducts, getNewArrivalsProducts, getAllFeaturedOffers, getLookbookData, getJustForYouProducts, getAllSocialPosts, getHeroProducts } from '@/lib/catalog';
import { FeaturedProductsSection } from '@/components/homepage/FeaturedProductsSection';
import { HeroSection } from '@/components/homepage/HeroSection';
import { FeaturedOffers } from '@/components/homepage/FeaturedOffers';
import FeaturedCategories from '@/components/homepage/FeaturedCategories';
import { LookbookSection } from '@/components/homepage/LookbookSection';
import { TrendingProducts } from '@/components/homepage/TrendingProducts';
import { JustForYouSection } from '@/components/homepage/JustForYouSection';
import { SocialProofSection } from '@/components/homepage/SocialProofSection';
import { HomepageSkeleton } from '@/components/skeletons/HomepageSkeleton';

async function HomeContent() {
  // Data is fetched ONCE on the server when the page is requested
  // Hero first (its ids are excluded from the sections below), still in parallel
  // with every other query.
  const heroPromise = getHeroProducts();
  const featuredPromise = heroPromise.then((hero) =>
    getFeaturedSectionProducts(hero.map((h) => h.id), 12)
  );
  const newArrivalsPromise = heroPromise.then((hero) =>
    getNewArrivalsProducts(hero.map((h) => h.id), 16)
  );

  const [heroSlides, featuredProducts, newArrivalsRaw, featuredOffers, lookbookData, justForYouProducts, socialPosts] =
    await Promise.all([
      heroPromise,
      featuredPromise,
      newArrivalsPromise,
      getAllFeaturedOffers(),
      getLookbookData(),
      getJustForYouProducts(),
      getAllSocialPosts(),
    ]);

  // New Arrivals must not repeat what the Featured strip already shows.
  const shownFeatured = new Set(featuredProducts.map((p) => p.id));
  const newArrivals = newArrivalsRaw.filter((p) => !shownFeatured.has(p.id)).slice(0, 8);

  return (
    <>
      <HeroSection slides={heroSlides} />
      <FeaturedProductsSection products={featuredProducts} />
      <FeaturedOffers offers={featuredOffers} />
      <div className="md:hidden">
        <FeaturedCategories />
      </div>
      <TrendingProducts products={newArrivals} />
      <JustForYouSection products={justForYouProducts} />
      <LookbookSection lookbook={lookbookData} />
      <SocialProofSection socialPosts={socialPosts} />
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
