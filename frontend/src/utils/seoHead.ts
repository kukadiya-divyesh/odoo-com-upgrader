export const SITE_URL = "https://odoo.hedonistsolutions.in";
export const SITE_NAME = "Hedonist Solutions — Odoo Upgrader";

export interface DynamicSeoInput {
  title: string;
  description: string;
  keywords?: string;
  canonicalPath: string;
  ogType?: "website" | "article";
  jsonLd?: Record<string, unknown>[];
}

function setMetaByName(name: string, content: string) {
  let el = document.querySelector(`meta[name="${name}"]`);
  if (!el) {
    el = document.createElement("meta");
    el.setAttribute("name", name);
    document.head.appendChild(el);
  }
  el.setAttribute("content", content);
}

function setMetaByProperty(property: string, content: string) {
  let el = document.querySelector(`meta[property="${property}"]`);
  if (!el) {
    el = document.createElement("meta");
    el.setAttribute("property", property);
    document.head.appendChild(el);
  }
  el.setAttribute("content", content);
}

function setLink(rel: string, href: string, hreflang?: string) {
  const selector = hreflang
    ? `link[rel="${rel}"][hreflang="${hreflang}"]`
    : `link[rel="${rel}"]:not([hreflang])`;
  let el = document.querySelector(selector);
  if (!el) {
    el = document.createElement("link");
    el.setAttribute("rel", rel);
    if (hreflang) el.setAttribute("hreflang", hreflang);
    document.head.appendChild(el);
  }
  el.setAttribute("href", href);
}

export function applyDynamicSeo({
  title,
  description,
  keywords,
  canonicalPath,
  ogType = "website",
  jsonLd,
}: DynamicSeoInput) {
  const cleanPath = canonicalPath === "/" ? "/" : canonicalPath.replace(/\/+$/, "");
  const fullUrl = `${SITE_URL}${cleanPath}`;

  document.title = title;
  setMetaByName("description", description);
  if (keywords) setMetaByName("keywords", keywords);

  setLink("canonical", fullUrl);
  setLink("alternate", fullUrl, "en");
  setLink("alternate", fullUrl, "x-default");

  // Open Graph
  setMetaByProperty("og:type", ogType);
  setMetaByProperty("og:site_name", SITE_NAME);
  setMetaByProperty("og:title", title);
  setMetaByProperty("og:description", description);
  setMetaByProperty("og:url", fullUrl);
  setMetaByProperty("og:image", `${SITE_URL}/og-image.png`);
  setMetaByProperty("og:image:type", "image/png");
  setMetaByProperty("og:image:width", "1200");
  setMetaByProperty("og:image:height", "630");

  // Twitter / X
  setMetaByName("twitter:card", "summary_large_image");
  setMetaByName("twitter:title", title);
  setMetaByName("twitter:description", description);
  setMetaByName("twitter:image", `${SITE_URL}/og-image.png`);

  // Dynamic route-specific JSON-LD (BreadcrumbList, FAQPage, HowTo, TechArticle)
  const existing = document.getElementById("dynamic-jsonld");
  if (existing) existing.remove();

  if (jsonLd && jsonLd.length > 0) {
    const script = document.createElement("script");
    script.type = "application/ld+json";
    script.id = "dynamic-jsonld";
    script.textContent = JSON.stringify({
      "@context": "https://schema.org",
      "@graph": jsonLd,
    });
    document.head.appendChild(script);
  }
}
