import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  serverExternalPackages: ["pdf-lib", "@pdf-lib/fontkit"],
  outputFileTracingIncludes: {
    "/api/orders/[orderId]/shopping-list": [
      "./public/fonts/**",
      "./public/galley-order-logo-dark.png",
    ],
  },
  experimental: {
    serverActions: {
      // Match ~15MB PDF uploads (+ multipart overhead)
      bodySizeLimit: "16mb",
    },
  },
};

export default nextConfig;
