import { useEffect } from "react";
import { resolveSeoMetadata } from "@shared/seo";

function upsertMeta(attr: "name" | "property", key: string, content: string) {
  let el = document.head.querySelector(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement("meta");
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute("content", content);
}

function upsertCanonical(href: string) {
  let el = document.head.querySelector('link[rel="canonical"]');
  if (!el) {
    el = document.createElement("link");
    el.setAttribute("rel", "canonical");
    document.head.appendChild(el);
  }
  el.setAttribute("href", href);
}

function syncJsonLd(schemas: Record<string, unknown>[]) {
  document.head
    .querySelectorAll('script[type="application/ld+json"][data-cush-seo="jsonld"]')
    .forEach((node) => node.remove());

  for (const schema of schemas) {
    const script = document.createElement("script");
    script.type = "application/ld+json";
    script.setAttribute("data-cush-seo", "jsonld");
    script.textContent = JSON.stringify(schema);
    document.head.appendChild(script);
  }
}

export function useSeo(pathname: string) {
  useEffect(() => {
    const hostname = window.location.hostname || "app.we-cush.com";
    const meta = resolveSeoMetadata(pathname, hostname);

    document.title = meta.title;
    upsertMeta("name", "description", meta.description);
    upsertMeta("name", "keywords", meta.keywords);
    upsertMeta("name", "robots", meta.robots);
    upsertCanonical(meta.canonicalUrl);

    upsertMeta("property", "og:type", meta.ogType);
    upsertMeta("property", "og:site_name", meta.ogSiteName);
    upsertMeta("property", "og:url", meta.canonicalUrl);
    upsertMeta("property", "og:title", meta.ogTitle);
    upsertMeta("property", "og:description", meta.ogDescription);
    upsertMeta("property", "og:image", meta.ogImage);
    upsertMeta("property", "og:image:width", "1200");
    upsertMeta("property", "og:image:height", "630");
    upsertMeta("property", "og:image:alt", meta.ogImageAlt);
    upsertMeta("property", "og:locale", "en_GB");

    upsertMeta("name", "twitter:card", meta.twitterCard);
    upsertMeta("name", "twitter:title", meta.twitterTitle);
    upsertMeta("name", "twitter:description", meta.twitterDescription);
    upsertMeta("name", "twitter:image", meta.twitterImage);
    upsertMeta("name", "twitter:image:alt", meta.ogImageAlt);

    syncJsonLd(meta.jsonLd);
  }, [pathname]);
}
