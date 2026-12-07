import { MetadataRoute } from 'next';
import { absoluteUrl } from '@/lib/siteUrl';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: ['/admin', '/api', '/checkout', '/account', '/payment', '/auth'],
    },
    sitemap: absoluteUrl('/sitemap.xml'),
  };
}
