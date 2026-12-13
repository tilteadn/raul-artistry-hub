/**
 * Regenerating a thumbnail rebuilds it from the untouched original, stores it
 * under a new path (old paths are cached for a year) and points the artwork
 * at it. Artworks already rebuilt are reported as up to date.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const calls = vi.hoisted(() => ({
  upload: vi.fn(async (path: string) => ({ data: { path }, error: null })),
  update: vi.fn(),
  rows: [] as Array<{ id: string; title: string; image_url: string; thumbnail_url: string | null }>,
  updatedRows: [{ id: "a1" }] as Array<{ id: string }>,
}));

vi.mock("@/integrations/supabase/client", () => {
  const BASE = "https://x.supabase.co/storage/v1/object/public/artwork_images/";
  return {
    supabase: {
      storage: {
        from: () => ({
          upload: calls.upload,
          getPublicUrl: (path: string) => ({ data: { publicUrl: BASE + path } }),
        }),
      },
      from: () => ({
        select: () => ({ order: async () => ({ data: calls.rows, error: null }) }),
        update: (values: unknown) => {
          calls.update(values);
          return { eq: () => ({ select: async () => ({ data: calls.updatedRows, error: null }) }) };
        },
      }),
    },
  };
});

const generate = vi.hoisted(() => vi.fn(async () => new File(["thumb"], "t.jpg", { type: "image/jpeg" })));
vi.mock("@/utils/artwork/imageUtils", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  generateThumbnailFile: generate,
}));

import { getThumbnailSources, regenerateThumbnail } from "@/utils/artwork/supabaseArtworkService";

const ORIGINAL = "https://x.supabase.co/storage/v1/object/public/artwork_images/abc-Pool-I.png";

beforeEach(() => {
  vi.clearAllMocks();
  calls.updatedRows = [{ id: "a1" }];
  vi.stubGlobal("fetch", vi.fn(async () => new Response(new Blob(["original"]))));
});

describe("regenerateThumbnail", () => {
  it("builds it from the original, under a new versioned path, and points the artwork at it", async () => {
    const url = await regenerateThumbnail({
      id: "a1",
      title: "Pool I",
      imageUrl: ORIGINAL,
      thumbnailUrl: "https://x.supabase.co/storage/v1/object/public/artwork_images/thumbnails/abc-Pool-I.jpg",
      upToDate: false,
    });

    expect(fetch).toHaveBeenCalledWith(ORIGINAL);
    expect(generate).toHaveBeenCalledOnce();
    const [path] = calls.upload.mock.calls[0];
    expect(path).toMatch(/^thumbnails\/abc-Pool-I-v[0-9a-f]{8}\.jpg$/);
    expect(url).toBe(`https://x.supabase.co/storage/v1/object/public/artwork_images/${path}`);
    expect(calls.update).toHaveBeenCalledWith({ thumbnail_url: url });
  });

  it("fails when the update is filtered out (no admin session)", async () => {
    calls.updatedRows = [];
    await expect(
      regenerateThumbnail({ id: "a1", title: "Pool I", imageUrl: ORIGINAL, thumbnailUrl: null, upToDate: false })
    ).rejects.toThrow(/sesión/);
  });
});

describe("getThumbnailSources", () => {
  it("marks artworks already rebuilt as up to date", async () => {
    calls.rows = [
      { id: "1", title: "Viejo", image_url: ORIGINAL, thumbnail_url: ".../thumbnails/abc-Pool-I.jpg" },
      { id: "2", title: "Nuevo", image_url: ORIGINAL, thumbnail_url: ".../thumbnails/abc-Pool-I-v1a2b3c4d.jpg" },
      { id: "3", title: "Sin miniatura", image_url: ORIGINAL, thumbnail_url: null },
    ];
    const sources = await getThumbnailSources();
    expect(sources.map((s) => [s.title, s.upToDate])).toEqual([
      ["Viejo", false],
      ["Nuevo", true],
      ["Sin miniatura", false],
    ]);
  });
});
