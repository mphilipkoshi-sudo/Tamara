import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // libSQL ships native binaries; let Node load them at runtime instead of bundling them.
  // The chat SQL runner also require()s "libsql" from a child process, so it must stay in node_modules.
  serverExternalPackages: ["@libsql/client", "libsql"],
  outputFileTracingIncludes: {
    "/api/chat": ["./node_modules/libsql/**/*", "./node_modules/@libsql/**/*"],
  },
  poweredByHeader: false,
  // Baseline security headers on every response (Security lane). No full CSP: Next's inline bootstrap
  // scripts and the theme script would need nonces; frame-ancestors alone blocks clickjacking.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
          ...(process.env.NODE_ENV === "production"
            ? [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" }]
            : []),
        ],
      },
    ];
  },
};

export default nextConfig;
