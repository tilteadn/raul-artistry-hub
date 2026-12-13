/**
 * Resized copies of artwork images, served by Supabase Storage's image
 * transformation endpoint. It also sends WebP or AVIF to browsers that
 * accept them, so a 2.4 MB original JPEG arrives as a ~150 KB picture.
 *
 * Only URLs of our own public bucket are rewritten; anything else (local
 * files in /lovable-uploads, blob: previews of an upload) is returned as is.
 *
 * Kept free of browser APIs: vite.config.ts imports it at build time.
 */

const OBJECT_PATH = "/storage/v1/object/public/";
const RENDER_PATH = "/storage/v1/render/image/public/";

export const isStorageImage = (url: string | undefined | null): url is string =>
  typeof url === "string" && url.startsWith("https://") && url.includes(OBJECT_PATH);

/** The image at `url`, scaled down to `width` pixels wide (never up). */
export const resizedImageUrl = (url: string, width: number, quality = 80): string => {
  if (!isStorageImage(url)) return url;
  const [base] = url.split("?");
  return `${base.replace(OBJECT_PATH, RENDER_PATH)}?width=${Math.round(width)}&quality=${quality}&resize=contain`;
};

/** A srcset of resized copies, for <img srcSet>. Empty for other URLs. */
export const storageSrcSet = (url: string, widths: number[], quality = 80): string | undefined => {
  if (!isStorageImage(url)) return undefined;
  return widths.map((w) => `${resizedImageUrl(url, w, quality)} ${w}w`).join(", ");
};

/** Widths for grid cards (thumbnails are 1000 px on their longest side). */
export const GRID_WIDTHS = [320, 480, 640, 800];
/** Widths for the large image on an artwork page. */
export const DETAIL_WIDTHS = [640, 960, 1280, 1600, 2000];

/**
 * Preview image for WhatsApp, Instagram, Facebook… WhatsApp skips previews
 * whose image is much over ~300 KB, which most originals are; 1000 px at
 * quality 70 lands around 200 KB.
 */
export const shareImageUrl = (url: string): string => resizedImageUrl(url, 1000, 70);

/** `sizes` for the 1 / 2 / 3-column gallery and store grids. */
export const GRID_SIZES = "(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw";
