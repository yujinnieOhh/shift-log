import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // 이 앱은 화면 전부가 로그인 세션·오늘 날짜에 따라 달라지는 동적 화면이라
  // Cache Components(Suspense 경계 필수)는 끈다. 캐시가 필요해지면 그때 켠다.
  cacheComponents: false,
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
