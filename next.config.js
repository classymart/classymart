const nextConfig = {
  images: {
    // Cloudinary resizes the images itself (src/lib/cloudinaryLoader.ts), so the
    // browser loads them from res.cloudinary.com and /_next/image is never used.
    loader: 'custom',
    loaderFile: './src/lib/cloudinaryLoader.ts',
    remotePatterns: [
      { protocol: 'https', hostname: 'res.cloudinary.com', pathname: '/**' },
    ],
    // Few widths = few derived images per photo on Cloudinary. The loader rounds
    // any other width up to one of these; keep CLOUDINARY_WIDTHS in step.
    deviceSizes: [640, 828, 1200, 1920],
    imageSizes: [128, 256, 384],
  },
  output: 'standalone',
  experimental: {
    // Admin product form uploads images through a server action (default limit is 1 MB).
    serverActions: { bodySizeLimit: '12mb' },
  },
};

module.exports = nextConfig;
