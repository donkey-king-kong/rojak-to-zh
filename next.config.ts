import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // Written into the page and /api/version at build time, so an open tab can
  // tell that a newer version is deployed (ADR-0015). Empty outside Vercel.
  env: { APP_VERSION: process.env.VERCEL_GIT_COMMIT_SHA ?? "" },
};

export default nextConfig;
