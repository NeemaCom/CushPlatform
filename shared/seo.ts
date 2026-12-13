export interface SeoMetadata {
  title: string;
  description: string;
  keywords: string;
  canonicalUrl: string;
  robots: string;
  ogType: "website" | "article";
  ogTitle: string;
  ogDescription: string;
  ogImage: string;
  ogImageAlt: string;
  ogSiteName: string;
  twitterCard: "summary_large_image";
  twitterTitle: string;
  twitterDescription: string;
  twitterImage: string;
  jsonLd: Record<string, unknown>[];
}

export interface SearchEngineVerification {
  google?: string;
  bing?: string;
}

export const PASSPORT_ORIGIN = "https://app.we-cush.com";
export const VERIFY_ORIGIN = "https://verify.we-cush.com";

const INDEX_ROBOTS =
  "index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1";
const NOINDEX_ROBOTS = "noindex, nofollow";

const PASSPORT_OG_IMAGE = `${PASSPORT_ORIGIN}/og-cush-passport.png`;
const VERIFY_OG_IMAGE = `${VERIFY_ORIGIN}/og-cush-verify.png`;

const ORGANIZATION_SCHEMA = {
  "@type": "Organization",
  "@id": `${PASSPORT_ORIGIN}/#organization`,
  name: "Cush Global",
  alternateName: ["Cush", "Cush Technologies", "Cush Passport", "Cush Verify"],
  url: PASSPORT_ORIGIN,
  logo: {
    "@type": "ImageObject",
    url: `${PASSPORT_ORIGIN}/icon-512.png`,
    width: 512,
    height: 512,
  },
  description:
    "Cross-border financial identity infrastructure for economically invisible migrants, enabling portable financial history and alternative financial assessment across countries.",
  contactPoint: [
    {
      "@type": "ContactPoint",
      contactType: "customer support",
      email: "support@we-cush.com",
      availableLanguage: ["en"],
    },
    {
      "@type": "ContactPoint",
      contactType: "institutional enquiries",
      email: "verify@we-cush.com",
      availableLanguage: ["en"],
    },
  ],
};

const PASSPORT_WEBSITE_SCHEMA = {
  "@type": "WebSite",
  "@id": `${PASSPORT_ORIGIN}/#website`,
  name: "Cush Passport",
  url: PASSPORT_ORIGIN,
  description:
    "Cross-border financial identity infrastructure for migrants building portable financial history and alternative financial assessments.",
  publisher: { "@id": `${PASSPORT_ORIGIN}/#organization` },
  inLanguage: "en",
};

const VERIFY_WEBSITE_SCHEMA = {
  "@type": "WebSite",
  "@id": `${VERIFY_ORIGIN}/#website`,
  name: "Cush Verify",
  url: VERIFY_ORIGIN,
  description:
    "Institutional cross-border financial identity verification and consent-led alternative financial assessment reports.",
  publisher: { "@id": `${PASSPORT_ORIGIN}/#organization` },
  inLanguage: "en",
};

const PASSPORT_APP_SCHEMA = {
  "@type": "SoftwareApplication",
  "@id": `${PASSPORT_ORIGIN}/#passport-product`,
  name: "Cush Passport",
  applicationCategory: "FinanceApplication",
  operatingSystem: "Web",
  url: PASSPORT_ORIGIN,
  provider: { "@id": `${PASSPORT_ORIGIN}/#organization` },
  description:
    "Individual cross-border financial identity and alternative financial assessment built from dated funds, income history, cash-flow behaviour, and credit information across pre-arrival and post-arrival stages.",
  featureList: [
    "Pre-Arrival and Post-Arrival migrant financial history tracking",
    "Four-component alternative financial assessment (available funds, income strength, cash-flow behaviour, credit history)",
    "Multi-currency financial profile declarations and document upload review",
    "Consent-controlled shareable financial identity summary",
  ],
};

const VERIFY_SERVICE_SCHEMA = {
  "@type": "Service",
  "@id": `${VERIFY_ORIGIN}/#verify-service`,
  name: "Cush Verify",
  serviceType: "Cross-border financial identity verification",
  url: `${VERIFY_ORIGIN}/verify`,
  provider: { "@id": `${PASSPORT_ORIGIN}/#organization` },
  audience: {
    "@type": "BusinessAudience",
    audienceType: "Landlords, letting agents, lenders, and regulated institutions",
  },
  description:
    "Consent-led institutional access to cross-border financial identity and alternative financial assessment reports for newly arrived and international applicants.",
};

function breadcrumb(items: Array<{ name: string; url: string }>) {
  return {
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: item.url,
    })),
  };
}

function webPageSchema(
  url: string,
  name: string,
  description: string,
  websiteId: string,
) {
  return {
    "@type": "WebPage",
    "@id": `${url}#webpage`,
    url,
    name,
    description,
    isPartOf: { "@id": websiteId },
    about: { "@id": `${PASSPORT_ORIGIN}/#organization` },
    inLanguage: "en",
  };
}

const PASSPORT_FAQ_SCHEMA = {
  "@type": "FAQPage",
  mainEntity: [
    {
      "@type": "Question",
      name: "What is Cush Passport?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "Cush Passport is cross-border financial identity infrastructure for migrants. It compiles an individual alternative financial assessment from supported available funds, income history, cash-flow behaviour, and credit information across pre-arrival and post-arrival stages.",
      },
    },
    {
      "@type": "Question",
      name: "How does Cush handle missing financial history for newly arrived migrants?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "Missing inputs are clearly marked rather than treated as poor financial behaviour. Score and Confidence are shown separately so institutions and individuals can see what evidence supports the assessment.",
      },
    },
    {
      "@type": "Question",
      name: "How can an individual share their cross-border financial identity?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "Passport holders can share a controlled summary link or grant explicit consent to approved institutions using Cush Verify, and can revoke access at any time.",
      },
    },
  ],
};

const VERIFY_FAQ_SCHEMA = {
  "@type": "FAQPage",
  mainEntity: [
    {
      "@type": "Question",
      name: "What counts as a billable report on Cush Verify?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "Only a distinct, customer-authorised full financial identity report that is successfully returned counts against an institution's allocation. Consent requests alone and retries do not consume additional credits.",
      },
    },
    {
      "@type": "Question",
      name: "How does applicant consent work on Cush Verify?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "Every institutional report request requires explicit applicant authorisation through their Cush Passport account before financial identity data is shared.",
      },
    },
  ],
};

function normalizePath(pathname: string): string {
  const clean = pathname.split(/[?#]/, 1)[0].trim();
  if (!clean || clean === "/") return "/";
  return clean.endsWith("/") ? clean.slice(0, -1) : clean;
}

function isVerifyHostname(hostname: string): boolean {
  return hostname.trim().toLowerCase() === "verify.we-cush.com";
}

function makeMeta(
  partial: Omit<
    SeoMetadata,
    "ogTitle" | "ogDescription" | "twitterCard" | "twitterTitle" | "twitterDescription" | "twitterImage"
  > & {
    ogTitle?: string;
    ogDescription?: string;
    twitterTitle?: string;
    twitterDescription?: string;
  },
): SeoMetadata {
  return {
    ...partial,
    ogTitle: partial.ogTitle ?? partial.title,
    ogDescription: partial.ogDescription ?? partial.description,
    twitterCard: "summary_large_image",
    twitterTitle: partial.twitterTitle ?? partial.ogTitle ?? partial.title,
    twitterDescription:
      partial.twitterDescription ?? partial.ogDescription ?? partial.description,
    twitterImage: partial.ogImage,
  };
}

export function resolveSeoMetadata(
  pathname: string,
  hostname = "app.we-cush.com",
): SeoMetadata {
  const path = normalizePath(pathname);
  const onVerifyHost = isVerifyHostname(hostname) || path === "/verify" || path.startsWith("/verify/");

  // ── Cush Verify Public Indexable Routes ──────────────────────────────────
  if (path === "/verify" || (isVerifyHostname(hostname) && path === "/")) {
    const url = `${VERIFY_ORIGIN}/verify`;
    const title = "Cush Verify | Cross-Border Financial Identity Verification for Institutions";
    const description =
      "Access customer-authorised cross-border financial identity and alternative financial assessment reports for international and newly arrived applicants.";
    return makeMeta({
      title,
      description,
      keywords:
        "Cush Verify, cross-border financial identity, institutional verification, migrant financial history, alternative financial assessment, consent-led financial reports",
      canonicalUrl: url,
      robots: INDEX_ROBOTS,
      ogType: "website",
      ogImage: VERIFY_OG_IMAGE,
      ogImageAlt: "Cush Verify — Consent-led cross-border financial identity reports for institutions",
      ogSiteName: "Cush Verify",
      jsonLd: [
        {
          "@context": "https://schema.org",
          "@graph": [
            ORGANIZATION_SCHEMA,
            VERIFY_WEBSITE_SCHEMA,
            VERIFY_SERVICE_SCHEMA,
            webPageSchema(url, title, description, `${VERIFY_ORIGIN}/#website`),
            breadcrumb([{ name: "Cush Verify", url }]),
          ],
        },
      ],
    });
  }

  if (path === "/verify/how-it-works") {
    const url = `${VERIFY_ORIGIN}/verify/how-it-works`;
    const title = "How Cush Verify Works | Consent-Led Financial Identity Reports";
    const description =
      "See how institutions request customer-authorised cross-border financial identity reports, verify migrant financial history, and bill only on returned reports.";
    return makeMeta({
      title,
      description,
      keywords:
        "how Cush Verify works, consent-led verification, migrant financial history, cross-border financial identity, alternative financial assessment",
      canonicalUrl: url,
      robots: INDEX_ROBOTS,
      ogType: "website",
      ogImage: VERIFY_OG_IMAGE,
      ogImageAlt: "How Cush Verify consent-led cross-border financial identity verification works",
      ogSiteName: "Cush Verify",
      jsonLd: [
        {
          "@context": "https://schema.org",
          "@graph": [
            ORGANIZATION_SCHEMA,
            VERIFY_WEBSITE_SCHEMA,
            webPageSchema(url, title, description, `${VERIFY_ORIGIN}/#website`),
            breadcrumb([
              { name: "Cush Verify", url: `${VERIFY_ORIGIN}/verify` },
              { name: "How It Works", url },
            ]),
            VERIFY_FAQ_SCHEMA,
          ],
        },
      ],
    });
  }

  if (path === "/verify/pricing") {
    const url = `${VERIFY_ORIGIN}/verify/pricing`;
    const title = "Cush Verify Pricing | Institutional Plans & Report Credits";
    const description =
      "Transparent institutional pricing for Cush Verify cross-border financial identity reports. Pay only for authorised reports successfully returned.";
    return makeMeta({
      title,
      description,
      keywords:
        "Cush Verify pricing, institutional financial verification plans, cross-border financial assessment pricing, report credits",
      canonicalUrl: url,
      robots: INDEX_ROBOTS,
      ogType: "website",
      ogImage: VERIFY_OG_IMAGE,
      ogImageAlt: "Cush Verify institutional pricing and report credit plans",
      ogSiteName: "Cush Verify",
      jsonLd: [
        {
          "@context": "https://schema.org",
          "@graph": [
            ORGANIZATION_SCHEMA,
            VERIFY_WEBSITE_SCHEMA,
            VERIFY_SERVICE_SCHEMA,
            webPageSchema(url, title, description, `${VERIFY_ORIGIN}/#website`),
            breadcrumb([
              { name: "Cush Verify", url: `${VERIFY_ORIGIN}/verify` },
              { name: "Pricing", url },
            ]),
            VERIFY_FAQ_SCHEMA,
          ],
        },
      ],
    });
  }

  if (path === "/verify/api") {
    const url = `${VERIFY_ORIGIN}/verify/api`;
    const title = "Cush Verify API | Cross-Border Financial Identity Integration";
    const description =
      "Integrate consent-led cross-border financial identity and alternative financial assessment reports into institutional underwriting and onboarding workflows.";
    return makeMeta({
      title,
      description,
      keywords:
        "Cush Verify API, financial identity API, cross-border financial assessment API, institutional verification webhooks",
      canonicalUrl: url,
      robots: INDEX_ROBOTS,
      ogType: "website",
      ogImage: VERIFY_OG_IMAGE,
      ogImageAlt: "Cush Verify Institutional API for cross-border financial identity reports",
      ogSiteName: "Cush Verify",
      jsonLd: [
        {
          "@context": "https://schema.org",
          "@graph": [
            ORGANIZATION_SCHEMA,
            VERIFY_WEBSITE_SCHEMA,
            webPageSchema(url, title, description, `${VERIFY_ORIGIN}/#website`),
            breadcrumb([
              { name: "Cush Verify", url: `${VERIFY_ORIGIN}/verify` },
              { name: "API", url },
            ]),
          ],
        },
      ],
    });
  }

  if (path === "/verify/api-reference") {
    const url = `${VERIFY_ORIGIN}/verify/api-reference`;
    const title = "Cush Verify API Reference | Institutional Endpoints & OpenAPI";
    const description =
      "Technical endpoint reference, parameters, responses, and OpenAPI specification for the Cush Verify institutional financial identity API.";
    return makeMeta({
      title,
      description,
      keywords:
        "Cush Verify API reference, OpenAPI specification, financial identity endpoints, institutional verification API docs",
      canonicalUrl: url,
      robots: INDEX_ROBOTS,
      ogType: "website",
      ogImage: VERIFY_OG_IMAGE,
      ogImageAlt: "Cush Verify Institutional API Reference and OpenAPI documentation",
      ogSiteName: "Cush Verify",
      jsonLd: [
        {
          "@context": "https://schema.org",
          "@graph": [
            ORGANIZATION_SCHEMA,
            VERIFY_WEBSITE_SCHEMA,
            webPageSchema(url, title, description, `${VERIFY_ORIGIN}/#website`),
            breadcrumb([
              { name: "Cush Verify", url: `${VERIFY_ORIGIN}/verify` },
              { name: "API", url: `${VERIFY_ORIGIN}/verify/api` },
              { name: "API Reference", url },
            ]),
          ],
        },
      ],
    });
  }

  if (path === "/verify/apply") {
    const url = `${VERIFY_ORIGIN}/verify/apply`;
    const title = "Apply for Cush Verify | Institutional Account Registration";
    const description =
      "Open a Cush Verify institutional account to test sandbox workflows and request customer-authorised cross-border financial identity reports.";
    return makeMeta({
      title,
      description,
      keywords:
        "apply for Cush Verify, institutional onboarding, cross-border financial identity verification",
      canonicalUrl: url,
      robots: INDEX_ROBOTS,
      ogType: "website",
      ogImage: VERIFY_OG_IMAGE,
      ogImageAlt: "Apply for a Cush Verify institutional account",
      ogSiteName: "Cush Verify",
      jsonLd: [
        {
          "@context": "https://schema.org",
          "@graph": [
            ORGANIZATION_SCHEMA,
            VERIFY_WEBSITE_SCHEMA,
            webPageSchema(url, title, description, `${VERIFY_ORIGIN}/#website`),
            breadcrumb([
              { name: "Cush Verify", url: `${VERIFY_ORIGIN}/verify` },
              { name: "Apply", url },
            ]),
          ],
        },
      ],
    });
  }

  // ── Shared Legal Pages (Canonical per Active Host) ───────────────────────
  if (path === "/privacy-policy") {
    const origin = onVerifyHost ? VERIFY_ORIGIN : PASSPORT_ORIGIN;
    const url = `${origin}/privacy-policy`;
    const title = "Privacy Policy | Cush Global";
    const description =
      "How Cush Global handles account data, migrant financial history, provider connections, document evidence, consent records, and privacy rights.";
    return makeMeta({
      title,
      description,
      keywords:
        "Cush privacy policy, financial identity data protection, consent-led financial data, Cush Global privacy",
      canonicalUrl: url,
      robots: INDEX_ROBOTS,
      ogType: "website",
      ogImage: onVerifyHost ? VERIFY_OG_IMAGE : PASSPORT_OG_IMAGE,
      ogImageAlt: "Cush Global Privacy Policy",
      ogSiteName: onVerifyHost ? "Cush Verify" : "Cush Passport",
      jsonLd: [
        {
          "@context": "https://schema.org",
          "@graph": [
            ORGANIZATION_SCHEMA,
            webPageSchema(
              url,
              title,
              description,
              onVerifyHost ? `${VERIFY_ORIGIN}/#website` : `${PASSPORT_ORIGIN}/#website`,
            ),
            breadcrumb([
              { name: onVerifyHost ? "Cush Verify" : "Cush Passport", url: onVerifyHost ? `${VERIFY_ORIGIN}/verify` : PASSPORT_ORIGIN },
              { name: "Privacy Policy", url },
            ]),
          ],
        },
      ],
    });
  }

  if (path === "/terms-of-service") {
    const origin = onVerifyHost ? VERIFY_ORIGIN : PASSPORT_ORIGIN;
    const url = `${origin}/terms-of-service`;
    const title = "Terms of Service | Cush Global";
    const description =
      "Terms of Service governing access to Cush Passport and Cush Verify cross-border financial identity infrastructure.";
    return makeMeta({
      title,
      description,
      keywords: "Cush Terms of Service, Cush Passport terms, Cush Verify terms",
      canonicalUrl: url,
      robots: INDEX_ROBOTS,
      ogType: "website",
      ogImage: onVerifyHost ? VERIFY_OG_IMAGE : PASSPORT_OG_IMAGE,
      ogImageAlt: "Cush Global Terms of Service",
      ogSiteName: onVerifyHost ? "Cush Verify" : "Cush Passport",
      jsonLd: [
        {
          "@context": "https://schema.org",
          "@graph": [
            ORGANIZATION_SCHEMA,
            webPageSchema(
              url,
              title,
              description,
              onVerifyHost ? `${VERIFY_ORIGIN}/#website` : `${PASSPORT_ORIGIN}/#website`,
            ),
            breadcrumb([
              { name: onVerifyHost ? "Cush Verify" : "Cush Passport", url: onVerifyHost ? `${VERIFY_ORIGIN}/verify` : PASSPORT_ORIGIN },
              { name: "Terms of Service", url },
            ]),
          ],
        },
      ],
    });
  }

  // ── Cush Passport Public Indexable Routes ────────────────────────────────
  if (path === "/") {
    const url = `${PASSPORT_ORIGIN}/`;
    const title = "Cush Passport | Cross-Border Financial Identity for Migrants";
    const description =
      "Cross-border financial identity infrastructure for economically invisible migrants. Build a portable alternative financial assessment from supported funds, income, cash flow, and credit history.";
    return makeMeta({
      title,
      description,
      keywords:
        "cross-border financial identity, migrant financial history, financial identity, alternative financial assessment, Cush Passport, Cush Score, pre-arrival financial assessment, post-arrival financial identity",
      canonicalUrl: url,
      robots: INDEX_ROBOTS,
      ogType: "website",
      ogImage: PASSPORT_OG_IMAGE,
      ogImageAlt:
        "Cush Passport — Cross-border financial identity infrastructure for economically invisible migrants",
      ogSiteName: "Cush Passport",
      jsonLd: [
        {
          "@context": "https://schema.org",
          "@graph": [
            ORGANIZATION_SCHEMA,
            PASSPORT_WEBSITE_SCHEMA,
            PASSPORT_APP_SCHEMA,
            webPageSchema(url, title, description, `${PASSPORT_ORIGIN}/#website`),
            breadcrumb([{ name: "Cush Passport", url }]),
            PASSPORT_FAQ_SCHEMA,
          ],
        },
      ],
    });
  }

  if (path === "/sample") {
    const url = `${PASSPORT_ORIGIN}/sample`;
    const title = "Sample Cush Passport | Illustrative Alternative Financial Assessment";
    const description =
      "Preview an illustrative Cush Passport showing how Cush Score, Confidence, and supporting evidence present cross-border migrant financial history.";
    return makeMeta({
      title,
      description,
      keywords:
        "sample Cush Passport, illustrative Cush Score, alternative financial assessment example, migrant financial history demo",
      canonicalUrl: url,
      robots: INDEX_ROBOTS,
      ogType: "website",
      ogImage: PASSPORT_OG_IMAGE,
      ogImageAlt: "Illustrative Sample Cush Passport showing Cush Score and evidence summary",
      ogSiteName: "Cush Passport",
      jsonLd: [
        {
          "@context": "https://schema.org",
          "@graph": [
            ORGANIZATION_SCHEMA,
            PASSPORT_WEBSITE_SCHEMA,
            webPageSchema(url, title, description, `${PASSPORT_ORIGIN}/#website`),
            breadcrumb([
              { name: "Cush Passport", url: `${PASSPORT_ORIGIN}/` },
              { name: "Sample Passport", url },
            ]),
          ],
        },
      ],
    });
  }

  // ── Private, Auth, Workspace, and Dynamic Shareable Routes (noindex) ─────
  if (path === "/login") {
    return makeMeta({
      title: "Sign In | Cush Passport",
      description: "Sign in or create your Cush Passport account to manage your cross-border financial identity.",
      keywords: "Cush Passport sign in, financial identity account",
      canonicalUrl: `${PASSPORT_ORIGIN}/login`,
      robots: NOINDEX_ROBOTS,
      ogType: "website",
      ogImage: PASSPORT_OG_IMAGE,
      ogImageAlt: "Cush Passport sign in",
      ogSiteName: "Cush Passport",
      jsonLd: [],
    });
  }

  if (path.startsWith("/verify/")) {
    return makeMeta({
      title: "Cush Verify | Institutional Workspace",
      description: "Authenticated institutional access for Cush Verify.",
      keywords: "Cush Verify institutional workspace",
      canonicalUrl: `${VERIFY_ORIGIN}${path}`,
      robots: NOINDEX_ROBOTS,
      ogType: "website",
      ogImage: VERIFY_OG_IMAGE,
      ogImageAlt: "Cush Verify institutional workspace",
      ogSiteName: "Cush Verify",
      jsonLd: [],
    });
  }

  if (path.startsWith("/passport/")) {
    return makeMeta({
      title: "Shared Cush Passport | Private Financial Identity Summary",
      description: "Controlled private summary of an individual Cush Passport.",
      keywords: "Cush Passport shared summary",
      canonicalUrl: `${PASSPORT_ORIGIN}${path}`,
      robots: NOINDEX_ROBOTS,
      ogType: "website",
      ogImage: PASSPORT_OG_IMAGE,
      ogImageAlt: "Cush Passport private summary",
      ogSiteName: "Cush Passport",
      jsonLd: [],
    });
  }

  return makeMeta({
    title: "Cush Passport | Account & Dashboard",
    description: "Manage your individual Cush Passport financial identity and assessment.",
    keywords: "Cush Passport dashboard",
    canonicalUrl: `${PASSPORT_ORIGIN}${path}`,
    robots: NOINDEX_ROBOTS,
    ogType: "website",
    ogImage: PASSPORT_OG_IMAGE,
    ogImageAlt: "Cush Passport",
    ogSiteName: "Cush Passport",
    jsonLd: [],
  });
}

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function escapeJsonLd(obj: Record<string, unknown>): string {
  return JSON.stringify(obj).replace(/</g, "\\u003c");
}

export function renderSeoHeadTags(
  meta: SeoMetadata,
  verification: SearchEngineVerification = {},
): string {
  const lines: string[] = [
    `<title>${escapeHtmlAttr(meta.title)}</title>`,
    `<meta name="description" content="${escapeHtmlAttr(meta.description)}" />`,
    `<meta name="keywords" content="${escapeHtmlAttr(meta.keywords)}" />`,
    `<meta name="robots" content="${escapeHtmlAttr(meta.robots)}" />`,
    `<link rel="canonical" href="${escapeHtmlAttr(meta.canonicalUrl)}" />`,
    `<meta property="og:type" content="${escapeHtmlAttr(meta.ogType)}" />`,
    `<meta property="og:site_name" content="${escapeHtmlAttr(meta.ogSiteName)}" />`,
    `<meta property="og:url" content="${escapeHtmlAttr(meta.canonicalUrl)}" />`,
    `<meta property="og:title" content="${escapeHtmlAttr(meta.ogTitle)}" />`,
    `<meta property="og:description" content="${escapeHtmlAttr(meta.ogDescription)}" />`,
    `<meta property="og:image" content="${escapeHtmlAttr(meta.ogImage)}" />`,
    `<meta property="og:image:width" content="1200" />`,
    `<meta property="og:image:height" content="630" />`,
    `<meta property="og:image:alt" content="${escapeHtmlAttr(meta.ogImageAlt)}" />`,
    `<meta property="og:locale" content="en_GB" />`,
    `<meta name="twitter:card" content="${escapeHtmlAttr(meta.twitterCard)}" />`,
    `<meta name="twitter:title" content="${escapeHtmlAttr(meta.twitterTitle)}" />`,
    `<meta name="twitter:description" content="${escapeHtmlAttr(meta.twitterDescription)}" />`,
    `<meta name="twitter:image" content="${escapeHtmlAttr(meta.twitterImage)}" />`,
    `<meta name="twitter:image:alt" content="${escapeHtmlAttr(meta.ogImageAlt)}" />`,
  ];

  const googleToken = verification.google?.trim();
  if (googleToken) {
    lines.push(
      `<meta name="google-site-verification" content="${escapeHtmlAttr(googleToken)}" />`,
    );
  }

  const bingToken = verification.bing?.trim();
  if (bingToken) {
    lines.push(`<meta name="msvalidate.01" content="${escapeHtmlAttr(bingToken)}" />`);
  }

  for (const schema of meta.jsonLd) {
    lines.push(
      `<script type="application/ld+json" data-cush-seo="jsonld">${escapeJsonLd(schema)}</script>`,
    );
  }

  return lines.join("\n    ");
}

export const SEO_START_MARKER = "<!-- CUSH_SEO_HEAD_START -->";
export const SEO_END_MARKER = "<!-- CUSH_SEO_HEAD_END -->";

export function injectSeoIntoHtml(
  html: string,
  pathname: string,
  hostname = "app.we-cush.com",
  verification: SearchEngineVerification = {},
): string {
  const meta = resolveSeoMetadata(pathname, hostname);
  const rendered = `${SEO_START_MARKER}\n    ${renderSeoHeadTags(meta, verification)}\n    ${SEO_END_MARKER}`;

  const markerPattern = new RegExp(
    `${SEO_START_MARKER}[\\s\\S]*?${SEO_END_MARKER}`,
    "m",
  );
  if (markerPattern.test(html)) {
    return html.replace(markerPattern, rendered);
  }
  return html.replace("</head>", `    ${rendered}\n  </head>`);
}

export const STATIC_PRERENDER_ROUTES: Array<{
  route: string;
  hostname: string;
  outputFile: string;
}> = [
  { route: "/", hostname: "app.we-cush.com", outputFile: "index.html" },
  { route: "/sample", hostname: "app.we-cush.com", outputFile: "sample/index.html" },
  { route: "/privacy-policy", hostname: "app.we-cush.com", outputFile: "privacy-policy/index.html" },
  { route: "/terms-of-service", hostname: "app.we-cush.com", outputFile: "terms-of-service/index.html" },
  { route: "/login", hostname: "app.we-cush.com", outputFile: "login/index.html" },
  { route: "/dashboard", hostname: "app.we-cush.com", outputFile: "passport-private/index.html" },
  { route: "/verify", hostname: "verify.we-cush.com", outputFile: "verify/index.html" },
  { route: "/verify/how-it-works", hostname: "verify.we-cush.com", outputFile: "verify/how-it-works/index.html" },
  { route: "/verify/pricing", hostname: "verify.we-cush.com", outputFile: "verify/pricing/index.html" },
  { route: "/verify/api", hostname: "verify.we-cush.com", outputFile: "verify/api/index.html" },
  { route: "/verify/api-reference", hostname: "verify.we-cush.com", outputFile: "verify/api-reference/index.html" },
  { route: "/verify/apply", hostname: "verify.we-cush.com", outputFile: "verify/apply/index.html" },
  { route: "/verify/login", hostname: "verify.we-cush.com", outputFile: "verify/login/index.html" },
];
