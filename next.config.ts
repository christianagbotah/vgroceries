import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  // Canonical HTTPS portal only; do not change preview, localhost, or API routing.
  // HSTS intentionally omits includeSubDomains/preload until every host is reviewed.
  async headers() {
    const reportOnlyPolicy = [
      "default-src 'self'",
      "base-uri 'self'",
      "object-src 'none'",
      "frame-ancestors 'none'",
      "script-src 'self' 'unsafe-inline'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob: https:",
      "font-src 'self' data:",
      "connect-src 'self' https:",
      "worker-src 'self' blob:",
      "form-action 'self' https:",
    ].join("; ");
    return [{
      source: "/:path*",
      has: [{ type: "host" as const, value: "portal\\.varietygroceries\\.com" }],
      headers: [
        { key: "Strict-Transport-Security", value: "max-age=31536000" },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        // No external report endpoint or enforcement until observed dependencies
        // and the complete customer/staff/provider journeys have been reviewed.
        { key: "Content-Security-Policy-Report-Only", value: reportOnlyPolicy },
      ],
    }];
  },
  // Type errors fail the build — the application must type-check cleanly (tsc --noEmit in CI).
  typescript: {
    ignoreBuildErrors: false,
  },
  reactStrictMode: false,
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "images.unsplash.com" },
    ],
  },
  // Allow the sandbox preview proxy to request /_next/* assets without cross-origin warnings.
  allowedDevOrigins: ["preview-chat-d906d6ba-f705-46ad-a8c1-c0d56db34e11.space-z.ai"],
};

export default nextConfig;
