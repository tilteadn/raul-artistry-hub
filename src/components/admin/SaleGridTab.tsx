import { useEffect, useMemo, useState } from "react";
import { Check, Loader2, Pencil, RefreshCw, Search } from "lucide-react";
import { toast } from "sonner";
import { Artwork } from "@/types/artwork";
import { getAllArtworksWithSaleInfo, SaleChanges, updateArtworkSale } from "@/utils/store/storeService";
import { getImageUrl } from "@/utils/artwork/artworkService";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import PrintEditDialog, { PrintFields } from "@/components/admin/PrintEditDialog";
import { formatEuros, parsePrice } from "@/utils/store/price";

export type SaleKind = "original" | "print";

type StatusFilter = "todas" | "en-venta" | "fuera";

const TEXT: Record<SaleKind, { counter: string; help: string; on: string; off: string }> = {
  original: {
    counter: "obras en venta",
    help:
      "Toca una obra para poner el original a la venta o quitarlo. El precio es opcional: si lo dejas vacío, la tienda muestra «Precio a consultar».",
    on: "En venta",
    off: "No a la venta",
  },
  print: {
    counter: "obras con lámina a la venta",
    help:
      "Toca una obra para vender o dejar de vender su lámina. Con «Editar lámina» pones el precio, el tamaño de la reproducción y otros detalles.",
    on: "Lámina en venta",
    off: "Sin lámina",
  },
};

const isOn = (a: Artwork, kind: SaleKind) => (kind === "original" ? !!a.forSale : !!a.printForSale);

/**
 * Admin grid to put artworks on sale with one tap: their original, or a
 * print (lámina) of them, which has its own price and size. Built for a
 * tablet: large touch targets, no hover-only UI.
 */
const SaleGridTab = ({ kind = "original" }: { kind?: SaleKind }) => {
  const text = TEXT[kind];
  const [artworks, setArtworks] = useState<Artwork[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [status, setStatus] = useState<StatusFilter>("todas");
  const [collection, setCollection] = useState("todas");
  const [search, setSearch] = useState("");
  const [saving, setSaving] = useState<Set<string>>(new Set());
  const [editing, setEditing] = useState<Artwork | null>(null);

  const load = async () => {
    setLoading(true);
    setError(false);
    try {
      setArtworks(await getAllArtworksWithSaleInfo());
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const collections = useMemo(
    () => Array.from(new Set(artworks.map((a) => a.collection))).sort((a, b) => a.localeCompare(b, "es")),
    [artworks]
  );

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return artworks.filter((a) => {
      if (status === "en-venta" && !isOn(a, kind)) return false;
      if (status === "fuera" && isOn(a, kind)) return false;
      if (collection !== "todas" && a.collection !== collection) return false;
      if (q && !a.title.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [artworks, status, collection, search, kind]);

  const onCount = artworks.filter((a) => isOn(a, kind)).length;

  const setSavingFor = (id: string, on: boolean) =>
    setSaving((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });

  const patchLocal = (id: string, patch: Partial<Artwork>) =>
    setArtworks((prev) => prev.map((a) => (a.id === id ? { ...a, ...patch } : a)));

  /**
   * Optimistic write: show the change at once, roll back if it fails.
   * Returns whether it was saved.
   */
  const save = async (
    artwork: Artwork,
    patch: Partial<Artwork>,
    changes: SaleChanges,
    failure: string
  ): Promise<boolean> => {
    const previous: Partial<Artwork> = {};
    for (const key of Object.keys(patch) as (keyof Artwork)[]) {
      (previous as Record<string, unknown>)[key] = artwork[key];
    }
    patchLocal(artwork.id, patch);
    setSavingFor(artwork.id, true);
    try {
      await updateArtworkSale(artwork.id, changes);
      return true;
    } catch (e) {
      patchLocal(artwork.id, previous);
      toast.error(failure, { description: e instanceof Error ? e.message : undefined });
      return false;
    } finally {
      setSavingFor(artwork.id, false);
    }
  };

  const toggle = (artwork: Artwork) => {
    if (saving.has(artwork.id)) return;
    const next = !isOn(artwork, kind);
    const failure = `No se pudo actualizar "${artwork.title}"`;
    if (kind === "original") {
      save(artwork, { forSale: next }, { forSale: next }, failure);
    } else {
      save(artwork, { printForSale: next }, { printForSale: next }, failure);
    }
  };

  const saveOriginalPrice = async (artwork: Artwork, raw: string) => {
    const price = parsePrice(raw);
    if (price === undefined) {
      toast.error("Precio no válido", { description: "Escribe solo el número, por ejemplo 450." });
      return false;
    }
    if ((artwork.originalPrice ?? null) === price) return true;
    const ok = await save(
      artwork,
      { originalPrice: price ?? undefined },
      { originalPrice: price },
      `No se pudo guardar el precio de "${artwork.title}"`
    );
    if (ok) toast.success(price === null ? "Precio quitado" : `Precio guardado: ${formatEuros(price)}`);
    return ok;
  };

  const savePrint = async (artwork: Artwork, fields: PrintFields) => {
    const ok = await save(
      artwork,
      {
        printForSale: fields.forSale,
        printPrice: fields.price ?? undefined,
        printDimensions: fields.dimensions ?? undefined,
        printDetails: fields.details ?? undefined,
      },
      {
        printForSale: fields.forSale,
        printPrice: fields.price,
        printDimensions: fields.dimensions,
        printDetails: fields.details,
      },
      `No se pudo guardar la lámina de "${artwork.title}"`
    );
    if (ok) toast.success(`Lámina de "${artwork.title}" guardada`);
    return ok;
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center p-12 bg-secondary/50 rounded-lg">
        <Loader2 className="h-10 w-10 text-primary animate-spin mb-4" />
        <p className="text-muted-foreground">Cargando las obras...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center p-12 bg-destructive/10 rounded-lg">
        <p className="text-destructive mb-4">Error al cargar las obras</p>
        <Button variant="outline" onClick={load}>
          <RefreshCw className="h-4 w-4 mr-2" />
          Reintentar
        </Button>
      </div>
    );
  }

  const statusFilters: { value: StatusFilter; label: string }[] = [
    { value: "todas", label: "Todas" },
    { value: "en-venta", label: kind === "original" ? "En venta" : "Con lámina" },
    { value: "fuera", label: kind === "original" ? "Fuera de venta" : "Sin lámina" },
  ];

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <p className="text-lg">
          <span className="font-medium">{onCount}</span> de {artworks.length} {text.counter}
        </p>
        <p className="text-sm text-muted-foreground">{text.help}</p>
      </div>

      {/* Filters */}
      <div className="flex flex-col lg:flex-row gap-3">
        <div className="flex rounded-md border p-1 gap-1 w-full lg:w-auto" role="group" aria-label="Filtrar por estado">
          {statusFilters.map((f) => (
            <button
              key={f.value}
              type="button"
              onClick={() => setStatus(f.value)}
              aria-pressed={status === f.value}
              className={cn(
                "flex-1 lg:flex-none px-4 h-10 rounded text-sm font-medium transition-colors whitespace-nowrap",
                status === f.value ? "bg-primary text-primary-foreground" : "hover:bg-secondary"
              )}
            >
              {f.label}
            </button>
          ))}
        </div>
        <div className="flex gap-3 flex-1">
          <Select value={collection} onValueChange={setCollection}>
            <SelectTrigger className="h-12 flex-1 lg:max-w-[260px]">
              <SelectValue placeholder="Todas las colecciones" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="todas">Todas las colecciones</SelectItem>
              {collections.map((c) => (
                <SelectItem key={c} value={c}>
                  {c}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              type="search"
              placeholder="Buscar por título"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-12 pl-9"
            />
          </div>
        </div>
      </div>

      {visible.length === 0 ? (
        <p className="text-center text-muted-foreground py-12">No hay obras con estos filtros.</p>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 md:gap-4">
          {visible.map((artwork) => (
            <SaleCard
              key={artwork.id}
              artwork={artwork}
              kind={kind}
              saving={saving.has(artwork.id)}
              onToggle={() => toggle(artwork)}
              onSaveOriginalPrice={(raw) => saveOriginalPrice(artwork, raw)}
              onEditPrint={() => setEditing(artwork)}
            />
          ))}
        </div>
      )}

      {kind === "print" && (
        <PrintEditDialog
          artwork={editing}
          onOpenChange={(open) => !open && setEditing(null)}
          onSave={async (fields) => {
            if (!editing) return false;
            const ok = await savePrint(editing, fields);
            if (ok) setEditing(null);
            return ok;
          }}
        />
      )}
    </div>
  );
};

interface SaleCardProps {
  artwork: Artwork;
  kind: SaleKind;
  saving: boolean;
  onToggle: () => void;
  onSaveOriginalPrice: (raw: string) => Promise<boolean>;
  onEditPrint: () => void;
}

const SaleCard = ({ artwork, kind, saving, onToggle, onSaveOriginalPrice, onEditPrint }: SaleCardProps) => {
  const on = isOn(artwork, kind);
  const text = TEXT[kind];

  return (
    <div
      className={cn(
        "rounded-lg border overflow-hidden bg-background transition-shadow flex flex-col",
        on ? "ring-2 ring-emerald-500 border-emerald-500" : "border-border"
      )}
    >
      <button
        type="button"
        onClick={onToggle}
        aria-pressed={on}
        aria-label={`${artwork.title}: ${on ? `${text.on.toLowerCase()}, tocar para quitar` : `${text.off.toLowerCase()}, tocar para poner a la venta`}`}
        className="relative block w-full aspect-square shrink-0 overflow-hidden bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        <img
          src={getImageUrl(artwork.thumbnailUrl || artwork.imageUrl)}
          alt=""
          loading="lazy"
          draggable={false}
          className={cn("w-full h-full object-cover transition-all duration-200", !on && "grayscale opacity-40")}
          onError={(e) => {
            (e.target as HTMLImageElement).src = "/placeholder.svg";
          }}
        />
        <span
          className={cn(
            "absolute top-2 left-2 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium shadow",
            on ? "bg-emerald-500 text-white" : "bg-background/90 text-muted-foreground"
          )}
        >
          {on && <Check className="h-3.5 w-3.5" />}
          {on ? text.on : text.off}
        </span>
        {saving && (
          <span className="absolute top-2 right-2 rounded-full bg-background/90 p-1">
            <Loader2 className="h-4 w-4 animate-spin" />
          </span>
        )}
      </button>

      <div className="p-2.5 space-y-2 flex-1 flex flex-col">
        <div className="min-w-0">
          <p className="text-sm font-medium truncate" title={artwork.title}>
            {artwork.title}
          </p>
          <p className="text-xs text-muted-foreground truncate">{artwork.collection}</p>
        </div>
        {kind === "original" && on && <OriginalPriceInput artwork={artwork} onSave={onSaveOriginalPrice} />}
        {kind === "print" && (
          <div className="mt-auto space-y-2">
            {on && (
              <p className="text-xs text-muted-foreground leading-snug">
                {[artwork.printDimensions, artwork.printPrice != null ? formatEuros(artwork.printPrice) : "A consultar"]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            )}
            <Button
              type="button"
              variant="outline"
              className="w-full h-11"
              onClick={onEditPrint}
              aria-label={`Editar lámina de ${artwork.title}`}
            >
              <Pencil className="h-4 w-4 mr-2" />
              Editar lámina
            </Button>
          </div>
        )}
      </div>
    </div>
  );
};

const OriginalPriceInput = ({
  artwork,
  onSave,
}: {
  artwork: Artwork;
  onSave: (raw: string) => Promise<boolean>;
}) => {
  const [price, setPrice] = useState(artwork.originalPrice?.toString() ?? "");

  // Keep the field in sync after a rollback or reload.
  useEffect(() => {
    setPrice(artwork.originalPrice?.toString() ?? "");
  }, [artwork.originalPrice]);

  const commit = async () => {
    const ok = await onSave(price);
    if (!ok) setPrice(artwork.originalPrice?.toString() ?? "");
  };

  return (
    <div className="relative">
      <Input
        inputMode="decimal"
        enterKeyHint="done"
        placeholder="A consultar"
        aria-label={`Precio de ${artwork.title} en euros`}
        value={price}
        onChange={(e) => setPrice(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") (e.target as HTMLInputElement).blur();
        }}
        className="h-11 pr-8 text-base"
      />
      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground pointer-events-none">
        €
      </span>
    </div>
  );
};

export default SaleGridTab;
