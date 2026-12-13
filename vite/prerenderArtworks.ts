/**
 * Build step: one static HTML file per artwork, and a full sitemap.xml.
 *
 * The site is a single-page app, so every URL used to answer with the same
 * index.html, whose <head> names the artist and shows his portrait. WhatsApp,
 * Instagram and Facebook read only that HTML, so a shared link to a painting
 * never showed the painting. After `vite build` this writes
 *
 *   dist/obras/<id>.html     gallery page of each artwork
 *   dist/tienda/<id>.html    store page of each artwork on sale
 *   dist/sitemap.xml         static pages + every artwork
 *
 * Each file is index.html with that page's title, description, preview image
 * and schema.org data; the React app boots from it as usual. The host serves
 * /obras/<id> from obras/<id>.html and falls back to index.html for anything
 * without a file, such as an artwork added after the last publish.
 *
 * Artworks are read with the public (anon) key, which only sees what the
 * site shows anyway. If the database cannot be reached the build still
 * succeeds and keeps public/sitemap.xml.
 */
import fs from "node:fs/promises";
import path from "node:path";
import type { Plugin } from "vite";
import {
  SITE_URL,
  buildSitemap,
  galleryPageMeta,
  renderPageHtml,
  storePageMeta,
  type SeoArtwork,
  type SitemapEntry,
} from "../src/seo/artworkSeo";

interface ArtworkRow {
  id: string;
  title: string;
  subtitle: string | null;
  description: string | null;
  technique: string | null;
  year: string | null;
  dimensions: string | null;
  image_url: string;
  created_at: string | null;
  show_in_gallery: boolean | null;
  for_sale: boolean | null;
  original_price: number | null;
  original_available: boolean | null;
  print_for_sale: boolean | null;
  print_price: number | null;
}

const COLUMNS = [
  "id", "title", "subtitle", "description", "technique", "year", "dimensions",
  "image_url", "created_at", "show_in_gallery", "for_sale", "original_price",
  "original_available", "print_for_sale", "print_price",
].join(",");

const toSeo = (r: ArtworkRow): SeoArtwork => ({
  id: r.id,
  title: r.title,
  subtitle: r.subtitle,
  description: r.description,
  technique: r.technique,
  year: r.year,
  dimensions: r.dimensions,
  imageUrl: r.image_url,
  createdAt: r.created_at,
  forSale: r.for_sale,
  originalPrice: r.original_price,
  originalAvailable: r.original_available,
  printForSale: r.print_for_sale,
  printPrice: r.print_price,
});

// Ids end up in file names: only accept the shapes the database produces.
const SAFE_ID = /^[A-Za-z0-9-]{1,64}$/;

async function fetchArtworks(url: string, key: string): Promise<ArtworkRow[]> {
  const rows: ArtworkRow[] = [];
  const pageSize = 1000;
  for (let from = 0; ; from += pageSize) {
    const res = await fetch(`${url}/rest/v1/artworks?select=${COLUMNS}&order=created_at.desc`, {
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
        Range: `${from}-${from + pageSize - 1}`,
      },
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) throw new Error(`artworks request failed: ${res.status}`);
    const page = (await res.json()) as ArtworkRow[];
    rows.push(...page);
    if (page.length < pageSize) return rows;
  }
}

const STATIC_PAGES: SitemapEntry[] = [
  { url: `${SITE_URL}/`, changefreq: "weekly", priority: 1.0 },
  { url: `${SITE_URL}/obras`, changefreq: "weekly", priority: 0.9 },
  { url: `${SITE_URL}/sobre-mi`, changefreq: "monthly", priority: 0.7 },
  { url: `${SITE_URL}/contacto`, changefreq: "yearly", priority: 0.6 },
];

export function prerenderArtworks(options: {
  supabaseUrl?: string;
  supabaseKey?: string;
  storeEnabled: boolean;
}): Plugin {
  let outDir = "dist";
  return {
    name: "prerender-artworks",
    apply: "build",
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir);
    },
    async closeBundle() {
      const { supabaseUrl, supabaseKey, storeEnabled } = options;
      if (!supabaseUrl || !supabaseKey) {
        this.warn("prerender-artworks: no Supabase URL/key, skipped");
        return;
      }

      let rows: ArtworkRow[];
      try {
        rows = (await fetchArtworks(supabaseUrl, supabaseKey)).filter((r) => SAFE_ID.test(r.id));
      } catch (error) {
        this.warn(`prerender-artworks: ${(error as Error).message}; artwork pages not prerendered`);
        return;
      }

      const template = await fs.readFile(path.join(outDir, "index.html"), "utf8");
      const sitemap: SitemapEntry[] = [...STATIC_PAGES];
      if (storeEnabled) {
        sitemap.push({ url: `${SITE_URL}/tienda`, changefreq: "weekly", priority: 0.8 });
      }

      await fs.mkdir(path.join(outDir, "obras"), { recursive: true });
      if (storeEnabled) await fs.mkdir(path.join(outDir, "tienda"), { recursive: true });

      let gallery = 0;
      let store = 0;
      for (const row of rows) {
        const a = toSeo(row);

        if (row.show_in_gallery !== false) {
          const meta = galleryPageMeta(a);
          await fs.writeFile(path.join(outDir, "obras", `${row.id}.html`), renderPageHtml(template, meta));
          sitemap.push({ url: meta.canonicalUrl, lastmod: row.created_at, changefreq: "monthly", priority: 0.7 });
          gallery++;
        }

        if (storeEnabled && (row.for_sale || row.print_for_sale)) {
          // The static file serves /tienda/<id>; ?type=print reuses it. Show
          // the original when it is on sale, otherwise the print.
          const meta = storePageMeta(a, row.for_sale ? "original" : "print");
          await fs.writeFile(path.join(outDir, "tienda", `${row.id}.html`), renderPageHtml(template, meta));
          sitemap.push({ url: meta.canonicalUrl, lastmod: row.created_at, changefreq: "weekly", priority: 0.8 });
          store++;
        }
      }

      await fs.writeFile(path.join(outDir, "sitemap.xml"), buildSitemap(sitemap));
      this.info(`prerender-artworks: ${gallery} gallery pages, ${store} store pages, sitemap with ${sitemap.length} URLs`);
    },
  };
}
