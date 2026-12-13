/**
 * saveArtworkToDb against a fake Supabase client: a rejected storage upload
 * must reject the whole save and must not insert a row pointing at an image
 * that was never stored.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const fake = vi.hoisted(() => ({
  uploadError: null as null | { message: string; statusCode?: string },
  insert: vi.fn(),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    storage: {
      from: () => ({
        upload: vi.fn(async (path: string) =>
          fake.uploadError ? { data: null, error: fake.uploadError } : { data: { path }, error: null }
        ),
        getPublicUrl: (path: string) => ({ data: { publicUrl: `https://cdn.test/${path}` } }),
      }),
    },
    from: () => ({
      insert: (row: Record<string, unknown>) => {
        fake.insert(row);
        return {
          select: () => ({
            single: async () => ({
              data: { ...row, id: "new-id", created_at: new Date().toISOString() },
              error: null,
            }),
          }),
        };
      },
    }),
  },
}));

vi.mock("@/utils/artwork/imageUtils", () => ({
  detectImageOrientation: vi.fn(async () => "portrait"),
  generateThumbnailFile: vi.fn(async () => new File(["t"], "thumb.jpg", { type: "image/jpeg" })),
}));

import { saveArtworkToDb } from "@/utils/artwork/supabaseArtworkService";
import { describeSaveError, PERMISSION_ERROR_MESSAGE } from "@/utils/artwork/errors";
import type { Artwork } from "@/types/artwork";

const newArtwork = (): Artwork => ({
  id: "tmp",
  title: "Obra nueva",
  collection: "Mares",
  imageUrl: new File(["x"], "obra.jpg", { type: "image/jpeg" }),
  createdAt: new Date(),
});

beforeEach(() => {
  fake.uploadError = null;
  fake.insert.mockClear();
});

describe("saveArtworkToDb", () => {
  it("rejects, without inserting, when storage refuses the upload (non-admin account)", async () => {
    fake.uploadError = { statusCode: "403", message: "new row violates row-level security policy" };

    const error = await saveArtworkToDb(newArtwork()).catch((e) => e);

    expect(error).toBeTruthy();
    expect(fake.insert).not.toHaveBeenCalled();
    expect(describeSaveError(error)).toBe(PERMISSION_ERROR_MESSAGE);
  });

  it("uploads the image and thumbnail, then inserts the row with their URLs", async () => {
    const saved = await saveArtworkToDb(newArtwork());

    expect(fake.insert).toHaveBeenCalledTimes(1);
    const row = fake.insert.mock.calls[0][0];
    expect(row.title).toBe("Obra nueva");
    expect(row.collection).toBe("Mares");
    expect(row.image_url).toMatch(/^https:\/\/cdn\.test\/.+obra\.jpg$/);
    expect(row.thumbnail_url).toMatch(/^https:\/\/cdn\.test\/thumbnails\/.+\.jpg$/);
    expect(saved.id).toBe("new-id");
  });
});
