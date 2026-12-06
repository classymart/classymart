const nextConfig = {
  images: {
    domains: ["images.ctfassets.net", "res.cloudinary.com", "aura-perfume.vercel.app"],
    minimumCacheTTL: 60 * 60 * 24 * 30, // 30 days cache for images
    formats: ['image/avif', 'image/webp'], // Prefer modern formats
  },
  output: 'standalone',
  experimental: {
    // Admin product form uploads images through a server action (default limit is 1 MB).
    serverActions: { bodySizeLimit: '12mb' },
  },
};

module.exports = nextConfig;
