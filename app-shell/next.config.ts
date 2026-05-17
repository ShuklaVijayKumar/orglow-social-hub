import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    // Allow any hostname — needed for arbitrary Shopify CDN domains
    remotePatterns: [
      {
        protocol: "https",
        hostname: "**",
      },
    ],
  },
  async headers() {
    return [
      {
        // Allow the app to be embedded in the Chrome Extension sidepanel iframe
        source: "/(.*)",
        headers: [
          {
            key: "Content-Security-Policy",
            value: "frame-ancestors 'self' chrome-extension://*",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
