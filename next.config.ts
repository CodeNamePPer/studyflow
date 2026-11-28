import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  // old TODO UNIVERSE links keep working
  async redirects() {
    return [{ source: "/u/:id", destination: "/projects/:id", permanent: true }];
  },
};

export default nextConfig;
