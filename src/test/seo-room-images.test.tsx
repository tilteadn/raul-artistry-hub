/**
 * Shared-link previews and SEO (static HTML per artwork), the to-scale
 * "En una pared" view, and resized images from Supabase Storage.
 */
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";

import {
  artworkDescription,
  buildSitemap,
  galleryPageMeta,
  renderPageHtml,
  storePageMeta,
  type SeoArtwork,
} from "@/seo/artworkSeo";
import { resizedImageUrl, shareImageUrl, storageSrcSet } from "@/utils/artwork/imageUrls";
import { paintingSizeForImage, parseDimensions } from "@/utils/artwork/dimensions";
import RoomPreview, { photoPlacement, roomLayout } from "@/components/artwork/RoomPreview";
import type { RoomScene } from "@/config/roomScene";

// 1000 x 1500 px photo, 4 px per cm: a painting hangs centred at x 500 with
// its bottom at y 700, on a wall from x 60 to 940 and from y 80 down.
const SCENE: RoomScene = {
  src: "/room/test.webp",
  width: 1000,
  height: 1500,
  pxPerCm: 4,
  paintingCenterX: 500,
  paintingBottomY: 700,
  wall: { left: 60, top: 80, right: 940 },
  reference: "un sofá de 2,2 m",
};

const ORIGINAL =
  "https://kpsahmaxljekrpmpbejt.supabase.co/storage/v1/object/public/artwork_images/abc-Pool-XI.jpg";

const pool: SeoArtwork = {
  id: "03cc12fe-556d-402b-b7b4-cfdff5c339cd",
  title: "Pool XI",
  description: "No disponible",
  technique: "Óleo-Lienzo",
  year: "2018",
  dimensions: "54x54 cms",
  imageUrl: ORIGINAL,
  forSale: true,
  originalPrice: 950,
  originalAvailable: true,
};

const TEMPLATE = `<!DOCTYPE html><html lang="es"><head>
    <title>Raúl Álvarez | Artista</title>
    <meta name="description" content="Genérica" />
    <link rel="canonical" href="https://raulalvarezpintura.es" />
    <meta property="og:title" content="Genérica" />
    <meta property="og:description" content="Genérica" />
    <meta property="og:type" content="website" />
    <meta property="og:url" content="https://raulalvarezpintura.es" />
    <meta property="og:image" content="https://raulalvarezpintura.es/lovable-uploads/raulRetrato.jpg" />
    <meta name="twitter:title" content="Genérica" />
    <meta name="twitter:description" content="Genérica" />
    <meta name="twitter:image" content="https://raulalvarezpintura.es/lovable-uploads/raulRetrato.jpg" />
  </head><body><div id="root"></div><script type="module" src="/assets/index.js"></script></body></html>`;

describe("image URLs", () => {
  it("rewrites our storage URLs to the resizing endpoint", () => {
    expect(resizedImageUrl(ORIGINAL, 640)).toBe(
      "https://kpsahmaxljekrpmpbejt.supabase.co/storage/v1/render/image/public/artwork_images/abc-Pool-XI.jpg?width=640&quality=80&resize=contain",
    );
    expect(storageSrcSet(ORIGINAL, [320, 640])).toMatch(/width=320.* 320w, .*width=640.* 640w$/);
  });

  it("leaves local files and upload previews alone", () => {
    expect(resizedImageUrl("/lovable-uploads/iceberg.webp", 640)).toBe("/lovable-uploads/iceberg.webp");
    expect(resizedImageUrl("blob:http://localhost/123", 640)).toBe("blob:http://localhost/123");
    expect(storageSrcSet("/lovable-uploads/x.jpg", [320])).toBeUndefined();
  });

  it("uses a small enough preview image for WhatsApp", () => {
    expect(shareImageUrl(ORIGINAL)).toContain("width=1000&quality=70");
  });
});

describe("SEO metadata", () => {
  it("turns status-only descriptions into a real one", () => {
    expect(artworkDescription(pool)).toBe(
      "Pool XI (Óleo-Lienzo, 2018, 54x54 cms). Obra de Raúl Álvarez, pintura figurativa contemporánea, A Coruña. No disponible.",
    );
    expect(artworkDescription({ ...pool, description: "Un paisaje nocturno." })).toBe(
      "Un paisaje nocturno. (Óleo-Lienzo, 2018, 54x54 cms)",
    );
  });

  it("describes a gallery page as a VisualArtwork", () => {
    const meta = galleryPageMeta(pool);
    expect(meta.title).toBe("Pool XI | Raúl Álvarez");
    expect(meta.canonicalUrl).toBe(`https://raulalvarezpintura.es/obras/${pool.id}`);
    expect(meta.jsonLd).toMatchObject({
      "@type": "VisualArtwork",
      artMedium: "Óleo-Lienzo",
      size: "54x54 cms",
      creator: { name: "Raúl Álvarez" },
    });
  });

  it("describes a store page as a Product with its price", () => {
    const original = storePageMeta(pool, "original");
    expect(original.jsonLd).toMatchObject({
      "@type": "Product",
      offers: { price: "950.00", priceCurrency: "EUR", availability: "https://schema.org/InStock" },
    });
    const sold = storePageMeta({ ...pool, originalAvailable: false }, "original");
    expect((sold.jsonLd.offers as { availability: string }).availability).toBe("https://schema.org/SoldOut");

    const print = storePageMeta({ ...pool, printPrice: 40 }, "print");
    expect(print.canonicalUrl).toBe(`https://raulalvarezpintura.es/tienda/${pool.id}?type=print`);
    expect(print.jsonLd).toMatchObject({ offers: { price: "40.00" } });
  });

  it("writes the page's own tags into index.html and keeps the app script", () => {
    const html = renderPageHtml(TEMPLATE, galleryPageMeta({ ...pool, title: 'Mar "azul" <I>' }));

    expect(html).toContain("<title>Mar &quot;azul&quot; &lt;I&gt; | Raúl Álvarez</title>");
    expect(html).toContain(`<link data-rh="true" rel="canonical" href="https://raulalvarezpintura.es/obras/${pool.id}" />`);
    expect(html).toContain('<meta data-rh="true" property="og:type" content="article" />');
    expect(html).toMatch(/<meta data-rh="true" property="og:image" content="[^"]*render\/image[^"]*width=1000/);
    expect(html).toMatch(/<meta data-rh="true" name="twitter:image" content="[^"]*render\/image/);
    expect(html).not.toContain("raulRetrato");
    expect(html).not.toContain("Genérica");
    // The title's "<" cannot close the JSON-LD script early.
    expect(html).toContain('<script data-rh="true" type="application/ld+json">');
    expect(html).not.toMatch(/ld\+json">[^<]*<I>/);
    expect(html).toContain('<script type="module" src="/assets/index.js"></script>');
  });

  it("builds a sitemap", () => {
    const xml = buildSitemap([
      { url: "https://raulalvarezpintura.es/", priority: 1 },
      { url: "https://raulalvarezpintura.es/tienda/1?type=print", lastmod: "2026-12-13T10:00:00Z" },
    ]);
    expect(xml).toContain("<loc>https://raulalvarezpintura.es/tienda/1?type=print</loc>");
    expect(xml).toContain("<lastmod>2026-12-13</lastmod>");
    expect(xml).toContain("<priority>1.0</priority>");
  });
});

describe("dimensions", () => {
  it.each([
    ["50x50 cms", 50, 50],
    ["61X46 cms", 61, 46],
    ["46x38  cms", 46, 38],
    ["21x29 cms", 29, 21],
    ["40,5 × 30 cm", 40.5, 30],
    ["1x0,8 m", 100, 80],
  ])("reads %s", (text, long, short) => {
    expect(parseDimensions(text)).toEqual({ longCm: long, shortCm: short });
  });

  it.each([[""], [null], ["Medidas variables"], ["2x2 cms"], ["900x900 cms"]])("rejects %s", (text) => {
    expect(parseDimensions(text as string)).toBeNull();
  });

  it("gives the longer side to the image's longer edge", () => {
    const size = { longCm: 130, shortCm: 97 };
    expect(paintingSizeForImage(size, 1000, 1340)).toEqual({ widthCm: expect.closeTo(97, 0), heightCm: 130 });
    expect(paintingSizeForImage(size, 1340, 1000)).toEqual({ widthCm: 130, heightCm: expect.closeTo(97, 0) });
  });

  it("keeps big paintings on the wall and above the sofa", () => {
    for (const [w, h] of [[20, 20], [130, 162], [150, 100]]) {
      const l = roomLayout(w, h);
      expect(l.paintingY).toBeGreaterThan(0);
      expect(l.paintingX).toBeGreaterThan(0);
      expect(l.paintingY + h).toBeLessThan(l.sofaTop);
      expect(l.wallWidth).toBeGreaterThan(w);
    }
  });
});

describe("room photo", () => {
  it("places the painting at scale, as percentages of the photo", () => {
    // 100 x 50 cm: 400 x 200 px, from x 300 and y 500.
    expect(photoPlacement(SCENE, 100, 50)).toEqual({ left: 30, top: expect.closeTo(33.33, 2), width: 40, height: expect.closeTo(13.33, 2) });
  });

  it("does not fit paintings bigger than the free wall", () => {
    expect(photoPlacement(SCENE, 230, 50)).toBeNull(); // 920 px wide
    expect(photoPlacement(SCENE, 50, 160)).toBeNull(); // top at y 60
    expect(photoPlacement(SCENE, 220, 155)).not.toBeNull();
  });

  it("uses the photo when the painting fits and the drawn room when not", async () => {
    vi.stubGlobal("Image", class {
      onload: (() => void) | null = null;
      naturalWidth = 1000;
      naturalHeight = 1000;
      set src(_v: string) { queueMicrotask(() => this.onload?.()); }
    });
    const { unmount } = render(<RoomPreview imageUrl={ORIGINAL} size={{ longCm: 54, shortCm: 54 }} title="Pool XI" scene={SCENE} />);
    expect(await screen.findByText(/obra de 54 × 54 cm sobre un sofá de 2,2 m/)).toBeTruthy();
    unmount();

    render(<RoomPreview imageUrl={ORIGINAL} size={{ longCm: 300, shortCm: 300 }} title="Grande" scene={SCENE} />);
    expect(await screen.findByText(/obra de 300 × 300 cm sobre un sofá de 2 m/)).toBeTruthy();
    vi.unstubAllGlobals();
  });
});

describe("room view toggle", () => {
  class LoadedImage {
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    naturalWidth = 800;
    naturalHeight = 600;
    set src(_v: string) {
      queueMicrotask(() => this.onload?.());
    }
  }

  it("switches to the to-scale wall and back", async () => {
    vi.stubGlobal("Image", LoadedImage);
    const { default: RoomViewToggle } = await import("@/components/artwork/RoomViewToggle");

    render(
      <RoomViewToggle imageUrl={ORIGINAL} dimensions="100x75 cms" title="Pool XI">
        <img alt="obra" />
      </RoomViewToggle>,
    );
    expect(screen.getByAltText("obra")).toBeTruthy();

    fireEvent.click(screen.getByRole("radio", { name: /en una pared/i }));
    expect(await screen.findByText(/obra de 100 × 75 cm sobre un sofá de 2,8 m/)).toBeTruthy();
    expect(screen.queryByAltText("obra")).toBeNull();

    fireEvent.click(screen.getByRole("radio", { name: /ver la obra$/i }));
    expect(screen.getByAltText("obra")).toBeTruthy();
    vi.unstubAllGlobals();
  });

  it("is not offered when the size cannot be read", async () => {
    const { default: RoomViewToggle } = await import("@/components/artwork/RoomViewToggle");
    render(
      <RoomViewToggle imageUrl={ORIGINAL} dimensions="Medidas variables" title="X">
        <img alt="obra" />
      </RoomViewToggle>,
    );
    expect(screen.queryByRole("radio", { name: /en una pared/i })).toBeNull();
  });
});
