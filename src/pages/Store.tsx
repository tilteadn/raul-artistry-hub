import { useState, useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import { getStoreArtworks, getStorePrints } from "@/utils/store/storeService";
import { Artwork } from "@/types/artwork";
import StoreGrid from "@/components/store/StoreGrid";
import MetaTags from "@/components/MetaTags";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

type StoreTab = "originales" | "laminas";

const Empty = ({ what }: { what: string }) => (
  <div className="text-center py-16">
    <p className="text-muted-foreground text-lg">No hay {what} disponibles en este momento.</p>
    <p className="text-sm text-muted-foreground mt-2">Vuelve pronto para ver nuevas obras.</p>
  </div>
);

/**
 * Public store: originals and prints (láminas), each tapping through to
 * WhatsApp. The tab is kept in the URL (?tipo=laminas) so it can be shared.
 */
const Store = () => {
  const [originals, setOriginals] = useState<Artwork[]>([]);
  const [prints, setPrints] = useState<Artwork[]>([]);
  const [loading, setLoading] = useState(true);
  const [params, setParams] = useSearchParams();
  const tab: StoreTab = params.get("tipo") === "laminas" ? "laminas" : "originales";

  useEffect(() => {
    Promise.allSettled([getStoreArtworks(), getStorePrints()])
      .then(([o, p]) => {
        if (o.status === "fulfilled") setOriginals(o.value);
        else console.error("Error loading store artworks:", o.reason);
        if (p.status === "fulfilled") setPrints(p.value);
        else console.error("Error loading store prints:", p.reason);
      })
      .finally(() => setLoading(false));
  }, []);

  const setTab = (value: string) =>
    setParams(value === "laminas" ? { tipo: "laminas" } : {}, { replace: true });

  // Without any print on sale, keep the page as it was: originals only.
  const showTabs = loading || prints.length > 0;

  const skeleton = (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
      {[...Array(6)].map((_, i) => (
        <Skeleton key={i} className="aspect-[3/4] rounded-lg" />
      ))}
    </div>
  );

  const originalsGrid = loading ? skeleton : originals.length > 0 ? <StoreGrid artworks={originals} /> : <Empty what="obras" />;
  const printsGrid = loading ? skeleton : prints.length > 0 ? <StoreGrid artworks={prints} type="print" /> : <Empty what="láminas" />;

  return (
    <>
      <MetaTags
        title="Tienda | Raúl Álvarez"
        description="Adquiere obras originales y láminas de Raúl Álvarez. Consulta disponibilidad y precio directamente con el artista por WhatsApp."
        canonicalUrl="https://raulalvarezpintura.es/tienda"
      />

      <div className="min-h-screen pt-24 pb-16 px-4 md:px-8">
        <div className="container mx-auto max-w-7xl">
          <div className="text-center mb-10">
            <h1 className="font-serif text-4xl md:text-5xl font-medium text-primary mb-4">Tienda</h1>
            <p className="text-muted-foreground max-w-2xl mx-auto">
              Obras originales y láminas disponibles. Toca la que te interese y escribe directamente al
              artista por WhatsApp.
            </p>
          </div>

          {showTabs ? (
            <Tabs value={tab} onValueChange={setTab} className="space-y-8">
              <div className="flex justify-center">
                <TabsList className="h-12">
                  <TabsTrigger value="originales" className="h-10 px-6 text-base">
                    Originales
                  </TabsTrigger>
                  <TabsTrigger value="laminas" className="h-10 px-6 text-base">
                    Láminas
                  </TabsTrigger>
                </TabsList>
              </div>
              <TabsContent value="originales">{originalsGrid}</TabsContent>
              <TabsContent value="laminas">{printsGrid}</TabsContent>
            </Tabs>
          ) : (
            originalsGrid
          )}
        </div>
      </div>
    </>
  );
};

export default Store;
