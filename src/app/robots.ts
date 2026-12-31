import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  const baseUrl = "https://mistiqrcafe.vercel.app";

  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/legal/", "/llms.txt"],
        disallow: [
          "/admin",
          "/admin/",
          "/owner",
          "/owner/",
          "/cashier",
          "/kitchen",
          "/waiter",
          "/api/",
          "/r/",
        ],
      },
      {
        userAgent: [
          "GPTBot",
          "ChatGPT-User",
          "PerplexityBot",
          "ClaudeBot",
          "Google-Extended",
        ],
        allow: ["/", "/llms.txt", "/legal/"],
        disallow: ["/admin/", "/owner/", "/api/", "/r/"],
      },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
    host: baseUrl,
  };
}
