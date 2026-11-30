import type { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  return {
    sitemap: 'https://anim-8studios.com/sitemap.xml',
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: ['/clients', '/slcscoop', '/scoop'],
    },
  };
}
