import { readFileSync } from 'node:fs';
import type { NextConfig } from 'next';

/**
 * PUBLIC_DOCS_ENABLED lives in src/content.ts (the one switch the owner flips).
 * The five public guide routes are files named page.docs.tsx; they are routes
 * only while the switch is true, so a disabled switch exports no
 * /documentation/<guide>/ pages at all (no stray 404 shells).
 */
const docsOn = /PUBLIC_DOCS_ENABLED\s*=\s*true/.test(
  readFileSync(new URL('./src/content.ts', import.meta.url), 'utf8'),
);

/**
 * broadcastcopy.ai — static export, same deploy shape as apps/web so it can
 * ride the existing rsync pipeline. No basePath: this ships on its own apex
 * domain, not a repo subpath.
 */
const nextConfig: NextConfig = {
  output: 'export',
  pageExtensions: docsOn ? ['tsx', 'ts', 'docs.tsx'] : ['tsx', 'ts'],
  // Next 16's flat export writes /download as download.html BESIDE a download/
  // payload directory. Apache's DirectorySlash then 301s /download to
  // /download/, which has no index -> 403 on every subpage. Trailing slashes
  // make each route export as route/index.html, which the docroot's existing
  // .htaccess serves directly.
  trailingSlash: true,
  images: { unoptimized: true },
};

export default nextConfig;
