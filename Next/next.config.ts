import type { NextConfig } from "next";
import appConfig from "../eleuthia.json";

const elysiaUrl = "http://localhost:" + appConfig.elysia.port;

const nextConfig: NextConfig = {
  output: "standalone",
  cacheComponents: true,
  partialPrefetching: true,
  reactCompiler: true,
  async rewrites() {
    return [
      {
        source: "/elysia",
        destination: elysiaUrl,
      },
      {
        source: "/elysia/:path*",
        destination: elysiaUrl + "/:path*",
      },
    ];
  },
};

export default nextConfig;
