import { useEffect, useMemo, useState } from "react";
import { ArrowDown, ArrowUp, ExternalLink, Loader2, Plus, RefreshCw, Save, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { AboutContent, getAboutContent, saveAboutContent } from "@/utils/artist/aboutService";
import { CVSection } from "@/utils/artist/artistData";

const move = <T,>(list: T[], from: number, to: number): T[] => {
  if (to < 0 || to >= list.length) return list;
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
};

/**
 * Editor for the "Sobre mí" page: the biography and every CV section with
 * its entries (optional year + text). Nothing changes on the site until
 * "Guardar" is pressed.
 */
const AboutEditorTab = () => {
  const [saved, setSaved] = useState<AboutContent | null>(null);
  const [draft, setDraft] = useState<AboutContent | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoadError(false);
    setDraft(null);
    try {
      const content = await getAboutContent();
      setSaved(content);
      setDraft(content);
    } catch {
      setLoadError(true);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const dirty = useMemo(() => JSON.stringify(saved) !== JSON.stringify(draft), [saved, draft]);

  // Warn before leaving the page with unsaved changes.
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  if (loadError) {
    return (
      <div className="flex flex-col items-center justify-center p-12 bg-destructive/10 rounded-lg">
        <p className="text-destructive mb-4">No se pudo cargar el texto de «Sobre mí»</p>
        <Button variant="outline" onClick={load}>
          <RefreshCw className="h-4 w-4 mr-2" />
          Reintentar
        </Button>
      </div>
    );
  }

  if (!draft) {
    return (
      <div className="flex items-center justify-center gap-2 p-12 text-muted-foreground">
        <Loader2 className="h-5 w-5 animate-spin" /> Cargando…
      </div>
    );
  }

  const setSections = (update: (sections: CVSection[]) => CVSection[]) =>
    setDraft((d) => (d ? { ...d, sections: update(d.sections) } : d));

  const setSection = (index: number, patch: Partial<CVSection>) =>
    setSections((sections) => sections.map((s, i) => (i === index ? { ...s, ...patch } : s)));

  const save = async () => {
    setSaving(true);
    try {
      const clean = await saveAboutContent(draft);
      setSaved(clean);
      setDraft(clean);
      toast.success("«Sobre mí» guardado", { description: "Los cambios ya se ven en la web." });
    } catch (e) {
      toast.error("No se pudo guardar", { description: e instanceof Error ? e.message : undefined });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 pb-24">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground max-w-2xl">
          Edita la biografía y el currículum de la página «Sobre mí». Las entradas vacías se
          eliminan al guardar.
        </p>
        <Button asChild variant="outline">
          <a href="/sobre-mi" target="_blank" rel="noopener noreferrer">
            <ExternalLink className="h-4 w-4 mr-2" />
            Ver la página
          </a>
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Biografía</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          <Label htmlFor="about-biography" className="text-sm text-muted-foreground font-normal">
            Deja una línea en blanco para separar párrafos.
          </Label>
          <Textarea
            id="about-biography"
            value={draft.biography}
            onChange={(e) => setDraft({ ...draft, biography: e.target.value })}
            rows={14}
            className="text-base leading-relaxed"
          />
        </CardContent>
      </Card>

      <div className="space-y-4">
        <h3 className="font-serif text-xl">Currículum</h3>
        {draft.sections.map((section, si) => (
          <Card key={si}>
            <CardHeader className="pb-3">
              <div className="flex items-center gap-2">
                <Input
                  aria-label={`Título de la sección ${si + 1}`}
                  value={section.title}
                  onChange={(e) => setSection(si, { title: e.target.value })}
                  placeholder="Título de la sección (p. ej. EXPOSICIONES INDIVIDUALES)"
                  className="h-11 font-medium"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`Subir la sección ${section.title || si + 1}`}
                  disabled={si === 0}
                  onClick={() => setSections((s) => move(s, si, si - 1))}
                >
                  <ArrowUp className="h-4 w-4" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`Bajar la sección ${section.title || si + 1}`}
                  disabled={si === draft.sections.length - 1}
                  onClick={() => setSections((s) => move(s, si, si + 1))}
                >
                  <ArrowDown className="h-4 w-4" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`Eliminar la sección ${section.title || si + 1}`}
                  onClick={() => {
                    if (section.items.length === 0 || window.confirm(`¿Eliminar la sección «${section.title}» y sus ${section.items.length} entradas?`)) {
                      setSections((s) => s.filter((_, i) => i !== si));
                    }
                  }}
                >
                  <Trash2 className="h-4 w-4 text-destructive" />
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              {section.items.map((item, ii) => {
                const setItem = (patch: Partial<typeof item>) =>
                  setSection(si, { items: section.items.map((it, k) => (k === ii ? { ...it, ...patch } : it)) });
                return (
                  <div key={ii} className="flex flex-col sm:flex-row gap-2 sm:items-start">
                    <Input
                      aria-label={`Año de la entrada ${ii + 1} de ${section.title}`}
                      value={item.year ?? ""}
                      onChange={(e) => setItem({ year: e.target.value })}
                      placeholder="Año"
                      className="sm:w-24 h-10"
                    />
                    <Textarea
                      aria-label={`Texto de la entrada ${ii + 1} de ${section.title}`}
                      value={item.content}
                      onChange={(e) => setItem({ content: e.target.value })}
                      rows={2}
                      className="flex-1 min-h-10"
                    />
                    <div className="flex sm:flex-col gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        aria-label="Subir entrada"
                        disabled={ii === 0}
                        onClick={() => setSection(si, { items: move(section.items, ii, ii - 1) })}
                      >
                        <ArrowUp className="h-4 w-4" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        aria-label="Bajar entrada"
                        disabled={ii === section.items.length - 1}
                        onClick={() => setSection(si, { items: move(section.items, ii, ii + 1) })}
                      >
                        <ArrowDown className="h-4 w-4" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        aria-label="Eliminar entrada"
                        onClick={() => setSection(si, { items: section.items.filter((_, k) => k !== ii) })}
                      >
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </div>
                  </div>
                );
              })}
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setSection(si, { items: [...section.items, { year: "", content: "" }] })}
              >
                <Plus className="h-4 w-4 mr-1" />
                Añadir entrada
              </Button>
            </CardContent>
          </Card>
        ))}
        <Button
          type="button"
          variant="outline"
          onClick={() => setSections((s) => [...s, { title: "", items: [{ year: "", content: "" }] }])}
        >
          <Plus className="h-4 w-4 mr-1" />
          Añadir sección
        </Button>
      </div>

      {/* Always reachable while scrolling a long CV. */}
      <div className="fixed bottom-0 inset-x-0 z-40 border-t bg-background/95 backdrop-blur">
        <div className="container mx-auto px-6 py-3 flex items-center justify-end gap-3">
          <span className="text-sm text-muted-foreground" aria-live="polite">
            {dirty ? "Cambios sin guardar" : "Todo guardado"}
          </span>
          <Button variant="outline" disabled={!dirty || saving} onClick={() => setDraft(saved)}>
            Descartar
          </Button>
          <Button onClick={save} disabled={!dirty || saving}>
            {saving ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Save className="h-4 w-4 mr-2" />}
            Guardar
          </Button>
        </div>
      </div>
    </div>
  );
};

export default AboutEditorTab;
