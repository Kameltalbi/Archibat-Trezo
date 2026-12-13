import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  async headers() {
    return [{ source: "/api/:path*", headers: [{ key: "Cache-Control", value: "private, no-store" }] }];
  },
  cacheComponents: true,
  partialPrefetching: true,
  // unzipper charge @aws-sdk/client-s3 seulement pour S3, qui n'est pas utilisé.
  serverExternalPackages: ["exceljs", "unzipper"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
