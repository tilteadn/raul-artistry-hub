import { supabase } from "@/integrations/supabase/client";
import { artistInfo, CVSection, defaultBiography } from "@/utils/artist/artistData";

/** The "Sobre mí" page: biography and CV, editable from /admin. */
export interface AboutContent {
  biography: string;
  sections: CVSection[];
}

const ABOUT_KEY = "about";

/** What the page shows until something is saved from the admin. */
export const DEFAULT_ABOUT: AboutContent = {
  biography: defaultBiography,
  sections: artistInfo.cvSections,
};

const str = (v: unknown): string => (typeof v === "string" ? v : "");

/**
 * Accepts only the expected shape, so a malformed row can never break the
 * page: anything missing falls back to the built-in text.
 */
export const parseAboutContent = (value: unknown): AboutContent => {
  if (!value || typeof value !== "object") return DEFAULT_ABOUT;
  const v = value as Record<string, unknown>;
  const sections = Array.isArray(v.sections)
    ? v.sections
        .filter((s): s is Record<string, unknown> => !!s && typeof s === "object")
        .map((s) => ({
          title: str(s.title),
          items: (Array.isArray(s.items) ? s.items : [])
            .filter((i): i is Record<string, unknown> => !!i && typeof i === "object")
            .map((i) => ({ ...(str(i.year) ? { year: str(i.year) } : {}), content: str(i.content) })),
        }))
    : DEFAULT_ABOUT.sections;
  return {
    biography: typeof v.biography === "string" ? v.biography : DEFAULT_ABOUT.biography,
    sections,
  };
};

/** Drops empty entries and trims, as the editor saves it. */
export const cleanAboutContent = (content: AboutContent): AboutContent => ({
  biography: content.biography.trim(),
  sections: content.sections
    .map((s) => ({
      title: s.title.trim(),
      items: s.items
        .map((i) => ({ ...(i.year?.trim() ? { year: i.year.trim() } : {}), content: i.content.trim() }))
        .filter((i) => i.content !== ""),
    }))
    .filter((s) => s.title !== "" || s.items.length > 0),
});

export const getAboutContent = async (): Promise<AboutContent> => {
  const { data, error } = await supabase
    .from("site_content")
    .select("value")
    .eq("key", ABOUT_KEY)
    .maybeSingle();
  if (error) throw error;
  return data ? parseAboutContent(data.value) : DEFAULT_ABOUT;
};

/** Saves the page. Writes are restricted to admins by RLS. */
export const saveAboutContent = async (content: AboutContent): Promise<AboutContent> => {
  const clean = cleanAboutContent(content);
  const { data, error } = await supabase
    .from("site_content")
    .upsert({
      key: ABOUT_KEY,
      value: clean as unknown as import("@/integrations/supabase/types").Json,
      updated_at: new Date().toISOString(),
    })
    .select("key");
  if (error) throw error;
  // RLS filters the row out instead of erroring for a non-admin session.
  if (!data || data.length === 0) throw new Error("No se ha podido guardar (¿sesión caducada?)");
  return clean;
};
