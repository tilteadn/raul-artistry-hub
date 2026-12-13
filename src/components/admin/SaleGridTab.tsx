import { useEffect, useMemo, useState } from "react";
import { Check, Loader2, RefreshCw, Search } from "lucide-react";
import { toast } from "sonner";
import { Artwork } from "@/types/artwork";
import { getAllArtworksWithSaleInfo, updateArtworkSale } from "@/utils/store/storeService";
import { getImageUrl } from "@/utils/artwork/artworkService";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";

type StatusFilter = "todas" | "en-venta" | "fuera";

const STATUS_FILTERS: { value: StatusFilter; label: string }[] = [
  { value: "todas", label: "Todas" },
  { value: "en-venta", label: "En venta" },
  { value: "fuera", label: "Fuera de venta" },
];

/**
 * Admin grid to put artworks on sale or take them off with one tap, and set
 * their price. Built for a tablet: large touch targets, no hover-only UI.
 */
const SaleGridTab = () => {
  const [artworks, setArtworks] = useState<Artwork[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [status, setStatus] = useState<StatusFilter>("todas");
  const [collection, setCollection] = useState("todas");
  const [search, setSearch] = useState("");
  const [saving, setSaving] = useState<Set<string>>(new Set());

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
      if (status === "en-venta" && !a.forSale) return false;
      if (status === "fuera" && a.forSale) return false;
      if (collection !== "todas" && a.collection !== collection) return false;
      if (q && !a.title.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [artworks, status, collection, search]);

  const forSaleCount = artworks.filter((a) => a.forSale).length;

  const setSavingFor = (id: string, on: boolean) =>
    setSaving((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });

  const patchLocal = (id: string, patch: Partial<Artwork>) =>
    setArtworks((prev) => prev.map((a) => (a.id === id ? { ...a, ...patch } : a)));

  // Optimistic: flip immediately, roll back if the write fails.
  const toggleForSale = async (artwork: Artwork) => {
    if (saving.has(artwork.id)) return;
    const next = !artwork.forSale;
    patchLocal(artwork.id, { forSale: next });
    setSavingFor(artwork.id, true);
    try {
      await updateArtworkSale(artwork.id, { forSale: next });
    } catch (e) {
      patchLocal(artwork.id, { forSale: !next });
      toast.error(`No se pudo actualizar "${artwork.title}"`, {
        description: e instanceof Error ? e.message : undefined,
      });
    } finally {
      setSavingFor(artwork.id, false);
    }
  };

  const savePrice = async (artwork: Artwork, raw: string) => {
    const cleaned = raw.trim().replace(/\s|€/g, "").replace(",", ".");
    const price = cleaned === "" ? null : Number(cleaned);
    if (price !== null && (!Number.isFinite(price) || price < 0)) {
      toast.error("Precio no válido", { description: "Escribe solo el número, por ejemplo 450." });
      return false;
    }
    if ((artwork.originalPrice ?? null) === price) return true;

    const previous = artwork.originalPrice;
    patchLocal(artwork.id, { originalPrice: price ?? undefined });
    setSavingFor(artwork.id, true);
    try {
      await updateArtworkSale(artwork.id, { originalPrice: price });
      toast.success(price === null ? "Precio quitado" : `Precio guardado: ${price.toLocaleString("es-ES")} €`);
      return true;
    } catch (e) {
      patchLocal(artwork.id, { originalPrice: previous });
      toast.error(`No se pudo guardar el precio de "${artwork.title}"`, {
        description: e instanceof Error ? e.message : undefined,
      });
      return false;
    } finally {
      setSavingFor(artwork.id, false);
    }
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

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <p className="text-lg">
          <span className="font-medium">{forSaleCount}</span> de {artworks.length} obras en venta
        </p>
        <p className="text-sm text-muted-foreground">
          Toca una obra para ponerla o quitarla de la venta. El precio es opcional: si lo dejas vacío,
          la tienda muestra «Precio a consultar».
        </p>
      </div>

      {/* Filters */}
      <div className="flex flex-col lg:flex-row gap-3">
        <div className="flex rounded-md border p-1 gap-1 w-full lg:w-auto" role="group" aria-label="Filtrar por estado">
          {STATUS_FILTERS.map((f) => (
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
              saving={saving.has(artwork.id)}
              onToggle={() => toggleForSale(artwork)}
              onSavePrice={(raw) => savePrice(artwork, raw)}
            />
          ))}
        </div>
      )}
    </div>
  );
};

interface SaleCardProps {
  artwork: Artwork;
  saving: boolean;
  onToggle: () => void;
  onSavePrice: (raw: string) => Promise<boolean>;
}

const SaleCard = ({ artwork, saving, onToggle, onSavePrice }: SaleCardProps) => {
  const forSale = !!artwork.forSale;
  const [price, setPrice] = useState(artwork.originalPrice?.toString() ?? "");

  // Keep the field in sync after a rollback or reload.
  useEffect(() => {
    setPrice(artwork.originalPrice?.toString() ?? "");
  }, [artwork.originalPrice]);

  const commit = async () => {
    const ok = await onSavePrice(price);
    if (!ok) setPrice(artwork.originalPrice?.toString() ?? "");
  };

  return (
    <div
      className={cn(
        "rounded-lg border overflow-hidden bg-background transition-shadow",
        forSale ? "ring-2 ring-emerald-500 border-emerald-500" : "border-border"
      )}
    >
      <button
        type="button"
        onClick={onToggle}
        aria-pressed={forSale}
        aria-label={`${artwork.title}: ${forSale ? "en venta, tocar para quitar" : "fuera de venta, tocar para poner en venta"}`}
        className="relative block w-full aspect-square bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        <img
          src={getImageUrl(artwork.thumbnailUrl || artwork.imageUrl)}
          alt=""
          loading="lazy"
          draggable={false}
          className={cn(
            "w-full h-full object-cover transition-all duration-200",
            !forSale && "grayscale opacity-40"
          )}
          onError={(e) => {
            (e.target as HTMLImageElement).src = "/placeholder.svg";
          }}
        />
        <span
          className={cn(
            "absolute top-2 left-2 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium shadow",
            forSale ? "bg-emerald-500 text-white" : "bg-background/90 text-muted-foreground"
          )}
        >
          {forSale && <Check className="h-3.5 w-3.5" />}
          {forSale ? "En venta" : "No a la venta"}
        </span>
        {saving && (
          <span className="absolute top-2 right-2 rounded-full bg-background/90 p-1">
            <Loader2 className="h-4 w-4 animate-spin" />
          </span>
        )}
      </button>

      <div className="p-2.5 space-y-2">
        <div className="min-w-0">
          <p className="text-sm font-medium truncate" title={artwork.title}>
            {artwork.title}
          </p>
          <p className="text-xs text-muted-foreground truncate">{artwork.collection}</p>
        </div>
        {forSale && (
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
        )}
      </div>
    </div>
  );
};

export default SaleGridTab;
