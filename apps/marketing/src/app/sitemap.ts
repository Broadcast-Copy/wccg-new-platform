import type { MetadataRoute } from "next";
import { DOC_GUIDES } from "@/content-docs";
import { PUBLIC_DOCS_ENABLED } from "@/content";
import { PRODUCTS } from "@/content-site";
import { SITE_URL } from "@/lib/site";

export const dynamic = "force-static";

const PAGES = [
  "/", "/products/", "/how-a-day-runs-itself/", "/solutions/", "/pricing/",
  "/case-studies/wccg-1045-fm/", "/overview/", "/tour/", "/platform/", "/download/", "/developers/",
  "/documentation/", "/support/", "/changelog/", "/product-sheet/", "/about/",
  "/security/", "/contact/",
];

export default function sitemap(): MetadataRoute.Sitemap {
  const urls = [
    ...PAGES,
    ...PRODUCTS.map((p) => `/products/${p.slug}/`),
    ...(PUBLIC_DOCS_ENABLED ? DOC_GUIDES.map((g) => `/documentation/${g.slug}/`) : []),
  ];
  return urls.map((u) => ({ url: `${SITE_URL}${u}` }));
}
