import { describe, expect, it } from "vitest";
import {
  injectSeoIntoHtml,
  PASSPORT_ORIGIN,
  resolveSeoMetadata,
  STATIC_PRERENDER_ROUTES,
  VERIFY_ORIGIN,
} from "./seo";

const BASE_HTML = `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <!-- CUSH_SEO_HEAD_START -->
    <title>Placeholder</title>
    <!-- CUSH_SEO_HEAD_END -->
  </head>
  <body><div id="root"></div></body>
</html>`;

describe("Cush technical SEO registry", () => {
  it("provides unique titles, descriptions, canonical URLs, and index directives for all public pages", () => {
    const publicCases: Array<{ path: string; host: string; expectedCanonical: string }> = [
      { path: "/", host: "app.we-cush.com", expectedCanonical: `${PASSPORT_ORIGIN}/` },
      { path: "/sample", host: "app.we-cush.com", expectedCanonical: `${PASSPORT_ORIGIN}/sample` },
      { path: "/privacy-policy", host: "app.we-cush.com", expectedCanonical: `${PASSPORT_ORIGIN}/privacy-policy` },
      { path: "/terms-of-service", host: "app.we-cush.com", expectedCanonical: `${PASSPORT_ORIGIN}/terms-of-service` },
      { path: "/", host: "verify.we-cush.com", expectedCanonical: `${VERIFY_ORIGIN}/verify` },
      { path: "/verify", host: "verify.we-cush.com", expectedCanonical: `${VERIFY_ORIGIN}/verify` },
      { path: "/verify/how-it-works", host: "verify.we-cush.com", expectedCanonical: `${VERIFY_ORIGIN}/verify/how-it-works` },
      { path: "/verify/pricing", host: "verify.we-cush.com", expectedCanonical: `${VERIFY_ORIGIN}/verify/pricing` },
      { path: "/verify/api", host: "verify.we-cush.com", expectedCanonical: `${VERIFY_ORIGIN}/verify/api` },
      { path: "/verify/api-reference", host: "verify.we-cush.com", expectedCanonical: `${VERIFY_ORIGIN}/verify/api-reference` },
      { path: "/verify/apply", host: "verify.we-cush.com", expectedCanonical: `${VERIFY_ORIGIN}/verify/apply` },
    ];

    const seenTitles = new Set<string>();
    for (const item of publicCases) {
      const meta = resolveSeoMetadata(item.path, item.host);
      expect(meta.canonicalUrl).toBe(item.expectedCanonical);
      expect(meta.robots).toContain("index, follow");
      expect(meta.description.length).toBeGreaterThanOrEqual(70);
      expect(meta.description.length).toBeLessThanOrEqual(200);
      expect(meta.ogImage).toMatch(/^https:\/\/(app|verify)\.we-cush\.com\/og-cush-(passport|verify)\.png$/);
      expect(meta.twitterCard).toBe("summary_large_image");
      expect(meta.jsonLd.length).toBeGreaterThan(0);

      // `/` and `/verify` on verify.we-cush.com intentionally share canonical & title
      if (!(item.host === "verify.we-cush.com" && item.path === "/verify")) {
        expect(seenTitles.has(meta.title)).toBe(false);
        seenTitles.add(meta.title);
      }
    }
  });

  it("marks private, authenticated, and dynamic shared passport routes as noindex, nofollow", () => {
    const privateRoutes = [
      { path: "/login", host: "app.we-cush.com" },
      { path: "/dashboard", host: "app.we-cush.com" },
      { path: "/passport", host: "app.we-cush.com" },
      { path: "/passport/abc123token", host: "app.we-cush.com" },
      { path: "/passport/consent-invite", host: "app.we-cush.com" },
      { path: "/admin", host: "app.we-cush.com" },
      { path: "/account/security", host: "app.we-cush.com" },
      { path: "/verify/login", host: "verify.we-cush.com" },
      { path: "/verify/workspace", host: "verify.we-cush.com" },
      { path: "/verify/activate", host: "verify.we-cush.com" },
    ];

    for (const route of privateRoutes) {
      const meta = resolveSeoMetadata(route.path, route.host);
      expect(meta.robots).toBe("noindex, nofollow");
      expect(meta.jsonLd).toEqual([]);
    }
  });

  it("injects complete OG, Twitter, canonical, JSON-LD, and verification tags into HTML", () => {
    const rendered = injectSeoIntoHtml(BASE_HTML, "/", "app.we-cush.com", {
      google: "google-test-token",
      bing: "bing-test-token",
    });

    expect(rendered).toContain("<title>Cush Passport | Cross-Border Financial Identity for Migrants</title>");
    expect(rendered).toContain('<link rel="canonical" href="https://app.we-cush.com/" />');
    expect(rendered).toContain('<meta property="og:image" content="https://app.we-cush.com/og-cush-passport.png" />');
    expect(rendered).toContain('<meta name="twitter:card" content="summary_large_image" />');
    expect(rendered).toContain('<meta name="google-site-verification" content="google-test-token" />');
    expect(rendered).toContain('<meta name="msvalidate.01" content="bing-test-token" />');
    expect(rendered).toContain('<script type="application/ld+json" data-cush-seo="jsonld">');
    expect(rendered).toContain('"@type":"Organization"');
    expect(rendered).toContain('"@type":"FAQPage"');
  });

  it("includes prerender definitions for both Passport and Verify public pages plus private fallback", () => {
    const outputs = STATIC_PRERENDER_ROUTES.map((entry) => entry.outputFile);
    expect(outputs).toContain("index.html");
    expect(outputs).toContain("sample/index.html");
    expect(outputs).toContain("verify/index.html");
    expect(outputs).toContain("verify/pricing/index.html");
    expect(outputs).toContain("passport-private/index.html");
  });
});
