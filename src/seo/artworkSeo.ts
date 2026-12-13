/**
 * Titles, descriptions, preview images and schema.org data for artwork
 * pages. Used by the pages themselves (react-helmet, for Google, which runs
 * JavaScript) and by the build (vite.config.ts), which writes a static HTML
 * file per artwork so WhatsApp, Instagram and Facebook, which do not run
 * JavaScript, show the painting when a link is shared.
 *
 * No browser APIs and no "@/" imports here: the build loads it from Node.
 */
import { shareImageUrl } from "../utils/artwork/imageUrls";

export const SITE_URL = "https://raulalvarezpintura.es";
export const ARTIST_NAME = "Raúl Álvarez";
export const DEFAULT_SHARE_IMAGE = `${SITE_URL}/lovable-uploads/raulRetrato.jpg`;

/** The fields the SEO helpers need, whatever the source (DB row or Artwork). */
export interface SeoArtwork {
  id: string;
  title: string;
  subtitle?: string | null;
  description?: string | null;
  technique?: string | null;
  year?: string | null;
  dimensions?: string | null;
  imageUrl: string;
  createdAt?: string | null;
  forSale?: boolean | null;
  originalPrice?: number | null;
  originalAvailable?: boolean | null;
  printForSale?: boolean | null;
  printPrice?: number | null;
}

export type StoreType = "original" | "print";

export interface PageMeta {
  title: string;
  description: string;
  canonicalUrl: string;
  imageUrl: string;
  imageAlt: string;
  type: "website" | "article" | "product";
  jsonLd: Record<string, unknown>;
}

const clean = (value?: string | null) => (value ?? "").replace(/\s+/g, " ").trim();

const truncate = (text: string, max = 200) =>
  text.length <= max ? text : `${text.slice(0, max - 1).replace(/\s+\S*$/, "")}…`;

export const artworkUrl = (id: string) => `${SITE_URL}/obras/${id}`;
export const storeUrl = (id: string, type: StoreType) =>
  type === "print" ? `${SITE_URL}/tienda/${id}?type=print` : `${SITE_URL}/tienda/${id}`;

/** "Óleo sobre lienzo, 2020, 50x50 cms" from whatever is filled in. */
const facts = (a: SeoArtwork) =>
  [clean(a.technique), clean(a.year), clean(a.dimensions)].filter(Boolean).join(", ");

// The description field is mostly used as a status label ("No disponible",
// "A la venta", "Colección privada"), which says nothing about the painting
// on its own; those become a closing remark after a generated description.
const STATUS_LABELS = /^(no disponible|a la venta|colecci[oó]n privada|vendid[oa])\.?$/i;

export const artworkDescription = (a: SeoArtwork): string => {
  const text = clean(a.description);
  const tail = facts(a);
  const generated =
    `${clean(a.title)}${a.subtitle ? `, ${clean(a.subtitle)}` : ""}${tail ? ` (${tail})` : ""}. ` +
    `Obra de ${ARTIST_NAME}, pintura figurativa contemporánea, A Coruña.`;

  if (!text) return truncate(generated);
  if (STATUS_LABELS.test(text)) return truncate(`${generated} ${text.replace(/\.$/, "")}.`);
  return truncate(`${text}${tail ? ` (${tail})` : ""}`);
};

const artistLd = { "@type": "Person", name: ARTIST_NAME, url: SITE_URL };

const visualArtworkLd = (a: SeoArtwork, url: string, image: string) => {
  const ld: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "VisualArtwork",
    name: clean(a.title),
    url,
    image,
    creator: artistLd,
    description: artworkDescription(a),
  };
  if (a.year) ld.dateCreated = clean(a.year);
  if (a.technique) ld.artMedium = clean(a.technique);
  if (a.dimensions) ld.size = clean(a.dimensions);
  return ld;
};

export const galleryPageMeta = (a: SeoArtwork): PageMeta => {
  const url = artworkUrl(a.id);
  const image = shareImageUrl(a.imageUrl);
  return {
    title: `${clean(a.title)} | ${ARTIST_NAME}`,
    description: artworkDescription(a),
    canonicalUrl: url,
    imageUrl: image,
    imageAlt: `${clean(a.title)} - obra de ${ARTIST_NAME}`,
    type: "article",
    jsonLd: visualArtworkLd(a, url, image),
  };
};

export const storePageMeta = (a: SeoArtwork, type: StoreType): PageMeta => {
  const url = storeUrl(a.id, type);
  const image = shareImageUrl(a.imageUrl);
  const isPrint = type === "print";
  const price = isPrint ? a.printPrice : a.originalPrice;
  const available = isPrint ? true : a.originalAvailable !== false;
  const label = isPrint ? "Lámina" : "Original";

  const product: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: `${clean(a.title)} (${label.toLowerCase()})`,
    url,
    image,
    description: artworkDescription(a),
    brand: { "@type": "Brand", name: ARTIST_NAME },
  };
  if (price) {
    product.offers = {
      "@type": "Offer",
      url,
      price: Number(price).toFixed(2),
      priceCurrency: "EUR",
      availability: available ? "https://schema.org/InStock" : "https://schema.org/SoldOut",
      seller: artistLd,
    };
  }

  return {
    title: `${clean(a.title)} (${label}) | Tienda - ${ARTIST_NAME}`,
    description: artworkDescription(a),
    canonicalUrl: url,
    imageUrl: image,
    imageAlt: `${clean(a.title)} - ${label.toLowerCase()} de ${ARTIST_NAME}`,
    type: "product",
    jsonLd: product,
  };
};

// ------------------------------------------------------------ static HTML

const escapeHtml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** JSON for a <script> block: "</script>" inside a title cannot end it. */
export const jsonLdScript = (ld: Record<string, unknown>) =>
  JSON.stringify(ld).replace(/</g, "\\u003c");

/**
 * index.html with the page's own <title>, description, canonical link,
 * Open Graph and Twitter tags, plus its schema.org block. The React app
 * still boots from it exactly as from index.html. The tags carry
 * data-rh="true", react-helmet's marker, so once the app runs it replaces
 * them with its own instead of adding a second copy.
 */
export const renderPageHtml = (template: string, meta: PageMeta): string => {
  const t = escapeHtml(meta.title);
  const d = escapeHtml(meta.description);
  const u = escapeHtml(meta.canonicalUrl);
  const i = escapeHtml(meta.imageUrl);
  const alt = escapeHtml(meta.imageAlt);
  // og:type "product" is not part of plain Open Graph; previews only need
  // website or article.
  const ogType = meta.type === "website" ? "website" : "article";

  const set = (html: string, pattern: RegExp, replacement: string) =>
    pattern.test(html) ? html.replace(pattern, replacement) : html;

  let html = template;
  html = set(html, /<title>[\s\S]*?<\/title>/, `<title>${t}</title>`);
  html = set(html, /<meta name="description"[^>]*>/, `<meta data-rh="true" name="description" content="${d}" />`);
  html = set(html, /<link rel="canonical"[^>]*>/, `<link data-rh="true" rel="canonical" href="${u}" />`);
  html = set(html, /<meta property="og:title"[^>]*>/, `<meta data-rh="true" property="og:title" content="${t}" />`);
  html = set(html, /<meta property="og:description"[^>]*>/, `<meta data-rh="true" property="og:description" content="${d}" />`);
  html = set(html, /<meta property="og:type"[^>]*>/, `<meta data-rh="true" property="og:type" content="${ogType}" />`);
  html = set(html, /<meta property="og:url"[^>]*>/, `<meta data-rh="true" property="og:url" content="${u}" />`);
  html = set(
    html,
    /<meta property="og:image"[^>]*>/,
    `<meta data-rh="true" property="og:image" content="${i}" />\n    <meta data-rh="true" property="og:image:alt" content="${alt}" />`,
  );
  html = set(html, /<meta name="twitter:title"[^>]*>/, `<meta data-rh="true" name="twitter:title" content="${t}" />`);
  html = set(html, /<meta name="twitter:description"[^>]*>/, `<meta data-rh="true" name="twitter:description" content="${d}" />`);
  html = set(html, /<meta name="twitter:image"[^>]*>/, `<meta data-rh="true" name="twitter:image" content="${i}" />`);

  const extra =
    `    <meta data-rh="true" property="og:site_name" content="${escapeHtml(ARTIST_NAME)}" />\n` +
    `    <meta data-rh="true" property="og:locale" content="es_ES" />\n` +
    `    <script data-rh="true" type="application/ld+json">${jsonLdScript(meta.jsonLd)}</script>\n`;
  return html.replace("</head>", `${extra}  </head>`);
};

// ---------------------------------------------------------------- sitemap

export interface SitemapEntry {
  url: string;
  lastmod?: string | null;
  changefreq?: "daily" | "weekly" | "monthly" | "yearly";
  priority?: number;
}

export const buildSitemap = (entries: SitemapEntry[]): string => {
  const rows = entries.map((e) => {
    const parts = [`    <loc>${escapeHtml(e.url)}</loc>`];
    if (e.lastmod) parts.push(`    <lastmod>${e.lastmod.slice(0, 10)}</lastmod>`);
    if (e.changefreq) parts.push(`    <changefreq>${e.changefreq}</changefreq>`);
    if (e.priority !== undefined) parts.push(`    <priority>${e.priority.toFixed(1)}</priority>`);
    return `  <url>\n${parts.join("\n")}\n  </url>`;
  });
  return (
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${rows.join("\n")}\n</urlset>\n`
  );
};
