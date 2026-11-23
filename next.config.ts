import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    serverActions: {
      // Match ~15MB PDF uploads (+ multipart overhead)
      bodySizeLimit: "16mb",
    },
  },
};

export default nextConfig;
