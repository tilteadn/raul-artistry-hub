import { useState, useEffect, useRef } from "react";
import { Artwork } from "@/types/artwork";
import { getImageUrl } from "@/utils/artwork/artworkService";
import { GRID_SIZES, GRID_WIDTHS, storageSrcSet } from "@/utils/artwork/imageUrls";
import { generateWhatsAppLink } from "@/utils/store/storeService";
import { formatEuros } from "@/utils/store/price";
import { cn } from "@/lib/utils";
import { ImageOff, MessageCircle } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";

interface StoreGridProps {
  artworks: Artwork[];
  /** Sell the original, or a print (lámina) with its own size and price. */
  type?: "original" | "print";
}

const StoreGrid = ({ artworks, type = "original" }: StoreGridProps) => {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
      {artworks.map((artwork) => (
        <StoreCard key={artwork.id} artwork={artwork} type={type} />
      ))}
    </div>
  );
};

const formatPrice = (price?: number) => (price != null ? formatEuros(price) : "Precio a consultar");

/**
 * Tapping the card opens WhatsApp with a message about this artwork already
 * written, addressed to the artist.
 */
const StoreCard = ({ artwork, type }: { artwork: Artwork; type: "original" | "print" }) => {
  const isPrint = type === "print";
  const price = isPrint ? artwork.printPrice : artwork.originalPrice;
  const ref = useRef<HTMLAnchorElement>(null);
  const [isInView, setIsInView] = useState(false);
  const [hasError, setHasError] = useState(false);

  const imageUrl = getImageUrl(artwork.thumbnailUrl || artwork.imageUrl);
  const whatsappLink = generateWhatsAppLink(artwork, type);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setIsInView(true);
          observer.disconnect();
        }
      },
      { threshold: 0.1 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <a
      ref={ref}
      href={whatsappLink}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`Consultar por WhatsApp sobre ${isPrint ? "la lámina de " : ""}"${artwork.title}"`}
      className="block h-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-lg"
    >
      <Card
        className={cn(
          "h-full flex flex-col overflow-hidden border-0 shadow-none group",
          isInView ? "animate-slide-up" : "opacity-0"
        )}
      >
        {/* Same frame for every card so rows line up; the painting is
            contained, never cropped. */}
        <div
          className="relative w-full aspect-[4/5] overflow-hidden bg-secondary flex items-center justify-center p-4"
          onContextMenu={(e) => e.preventDefault()}
        >
          {hasError ? (
            <div className="w-full h-full flex items-center justify-center">
              <ImageOff className="w-12 h-12 text-muted-foreground opacity-50" />
            </div>
          ) : (
            <img
              src={imageUrl}
              srcSet={storageSrcSet(imageUrl, GRID_WIDTHS)}
              sizes={GRID_SIZES}
              alt={artwork.title}
              decoding="async"
              className="max-w-full max-h-full object-contain shadow-md transition-transform duration-700 group-hover:scale-[1.03]"
              loading="lazy"
              onError={() => setHasError(true)}
              draggable={false}
            />
          )}
        </div>

        <CardContent className="flex-1 flex flex-col p-4 bg-background">
          <h3 className="font-serif text-xl font-medium text-primary">{artwork.title}</h3>
          {artwork.subtitle && <p className="text-sm text-muted-foreground">{artwork.subtitle}</p>}
          {isPrint ? (
            <>
              <p className="text-xs text-muted-foreground mt-1">
                {["Lámina", artwork.printDimensions, artwork.collection].filter(Boolean).join(" · ")}
              </p>
              {artwork.printDetails && (
                <p className="text-xs text-muted-foreground mt-1">{artwork.printDetails}</p>
              )}
            </>
          ) : (
            <p className="text-xs text-muted-foreground mt-1">
              {[artwork.collection, artwork.technique, artwork.dimensions].filter(Boolean).join(" · ")}
            </p>
          )}
          <div className="flex items-center justify-between gap-3 mt-auto pt-3">
            <p className={cn("font-medium", price != null ? "text-lg text-primary" : "text-sm text-muted-foreground")}>
              {formatPrice(price)}
            </p>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#25D366] text-white text-sm font-medium px-3 py-1.5 shrink-0">
              <MessageCircle className="h-4 w-4" />
              Consultar
            </span>
          </div>
        </CardContent>
      </Card>
    </a>
  );
};

export default StoreGrid;
