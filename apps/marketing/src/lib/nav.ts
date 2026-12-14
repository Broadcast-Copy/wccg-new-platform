/**
 * The site's navigation, declared once so the header, the phone menu and the
 * footer cannot drift apart. The owner's order (2026-09-27) is Download,
 * Developers, Documentation, Support, then the waitlist button, then Log in /
 * the profile circle. 2026-12-14 redesign: Products goes FIRST (the product
 * hub is what a buyer wants before a download), and Pricing goes just before
 * Support; the owner's four stay in their order. Trailing slashes match the
 * export (`trailingSlash`), so no link costs a redirect on Apache.
 */
export const NAV_LINKS = [
  { href: "/products/", label: "Products" },
  { href: "/download/", label: "Download" },
  { href: "/developers/", label: "Developers" },
  { href: "/documentation/", label: "Documentation" },
  { href: "/pricing/", label: "Pricing" },
  { href: "/support/", label: "Support" },
] as const;

/** The one call to action. Inquiries, including pricing, go through it. */
export const WAITLIST_HREF = "/platform/#early-access";

/** The footer's columns. Legal pages are the owner's to write: not linked yet. */
export const FOOTER_GROUPS = [
  {
    title: "Products",
    links: [
      { href: "/products/", label: "All products" },
      { href: "/products/airsuite-on-air/", label: "AirSuite On-Air" },
      { href: "/products/production/", label: "Production" },
      { href: "/products/traffic/", label: "Traffic desk" },
      { href: "/products/studio-control/", label: "Studio Control & Manager" },
    ],
  },
  {
    title: "Solutions",
    links: [
      { href: "/solutions/#program-directors", label: "Program directors" },
      { href: "/solutions/#traffic-managers", label: "Traffic managers" },
      { href: "/solutions/#engineers", label: "Engineers" },
      { href: "/solutions/#owners-and-gms", label: "Owners and GMs" },
      { href: "/how-a-day-runs-itself/", label: "How a day runs itself" },
    ],
  },
  {
    title: "Company",
    links: [
      { href: "/about/", label: "About" },
      { href: "/case-studies/wccg-1045-fm/", label: "WCCG 104.5 FM" },
      { href: "/security/", label: "Security" },
      { href: "/contact/", label: "Contact" },
      { href: "/pricing/", label: "Pricing" },
    ],
  },
  {
    title: "Resources",
    links: [
      { href: "/documentation/", label: "Documentation" },
      { href: "/download/", label: "Download" },
      { href: "/changelog/", label: "Changelog" },
      { href: "/product-sheet/", label: "Product sheet" },
      { href: "/overview/", label: "Overview" },
      { href: "/tour/", label: "Station tour" },
      { href: "/developers/", label: "Developers" },
      { href: "/support/", label: "Support" },
    ],
  },
] as const;

/** "/download/" and "/download" name the same page. */
export function samePath(a: string, b: string): boolean {
  const norm = (p: string) => (p.length > 1 ? p.replace(/\/+$/, "") : p);
  return norm(a) === norm(b);
}
