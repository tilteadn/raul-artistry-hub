import { useState, useEffect } from "react";
import { getStoreArtworks } from "@/utils/store/storeService";
import { Artwork } from "@/types/artwork";
import StoreGrid from "@/components/store/StoreGrid";
import MetaTags from "@/components/MetaTags";
import { Skeleton } from "@/components/ui/skeleton";

const Store = () => {
  const [artworks, setArtworks] = useState<Artwork[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getStoreArtworks()
      .then(setArtworks)
      .catch((error) => console.error("Error loading store artworks:", error))
      .finally(() => setLoading(false));
  }, []);

  return (
    <>
      <MetaTags
        title="Tienda | Raúl Álvarez"
        description="Adquiere obras originales de Raúl Álvarez. Consulta disponibilidad y precio directamente con el artista por WhatsApp."
        canonicalUrl="https://raulalvarezpintura.es/tienda"
      />

      <div className="min-h-screen pt-24 pb-16 px-4 md:px-8">
        <div className="container mx-auto max-w-7xl">
          <div className="text-center mb-12">
            <h1 className="font-serif text-4xl md:text-5xl font-medium text-primary mb-4">
              Tienda
            </h1>
            <p className="text-muted-foreground max-w-2xl mx-auto">
              Obras originales disponibles. Toca la que te interese y escribe directamente al
              artista por WhatsApp.
            </p>
          </div>

          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {[...Array(6)].map((_, i) => (
                <Skeleton key={i} className="aspect-[3/4] rounded-lg" />
              ))}
            </div>
          ) : artworks.length > 0 ? (
            <StoreGrid artworks={artworks} />
          ) : (
            <div className="text-center py-16">
              <p className="text-muted-foreground text-lg">
                No hay obras disponibles en este momento.
              </p>
              <p className="text-sm text-muted-foreground mt-2">
                Vuelve pronto para ver nuevas obras.
              </p>
            </div>
          )}
        </div>
      </div>
    </>
  );
};

export default Store;
