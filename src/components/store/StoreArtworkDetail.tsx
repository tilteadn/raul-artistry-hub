import { useState } from "react";
import { MessageCircle, ImageOff } from "lucide-react";
import { Artwork } from "@/types/artwork";
import { getImageUrl } from "@/utils/artwork/artworkService";
import { generateWhatsAppLink } from "@/utils/store/storeService";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { getAspectRatioClass } from "@/utils/artwork/imageUtils";
import { DETAIL_WIDTHS, resizedImageUrl, storageSrcSet } from "@/utils/artwork/imageUrls";
import RoomViewToggle from "@/components/artwork/RoomViewToggle";
import PrintDetailsText from "@/components/store/PrintDetailsText";

interface StoreArtworkDetailProps {
  artwork: Artwork;
  type: 'original' | 'print';
}

// TODO: Replace with actual WhatsApp Business number
const WHATSAPP_NUMBER = "34620365249";

const StoreArtworkDetail = ({ artwork, type }: StoreArtworkDetailProps) => {
  const imageUrl = getImageUrl(artwork.imageUrl);
  // A copy sized for the screen instead of the multi-megabyte original.
  const pageImageSrc = resizedImageUrl(imageUrl, 1280);
  const pageImageSrcSet = storageSrcSet(imageUrl, DETAIL_WIDTHS);
  // Load and error are remembered per URL (see ArtworkDetail).
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const isImageLoaded = loadedSrc === pageImageSrc;
  const hasImageError = failedSrc === pageImageSrc;
  const aspectRatioClass = getAspectRatioClass(artwork.orientation);
  const price = type === 'original' ? artwork.originalPrice : artwork.printPrice;
  const isAvailable = type === 'original' ? artwork.originalAvailable : true;

  const handleContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    return false;
  };

  const whatsappLink = generateWhatsAppLink(artwork, type, WHATSAPP_NUMBER);

  const artworkAltText = `${artwork.title}${artwork.subtitle ? ` - ${artwork.subtitle}` : ''} - Obra de Raúl Álvarez`;

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-8 animate-fade-in">
      {/* Image */}
      <div className="w-full md:sticky md:top-24 h-fit">
        <RoomViewToggle
          imageUrl={imageUrl}
          // A print has its own size, not the painting's.
          dimensions={type === 'print' ? artwork.printDimensions : artwork.dimensions}
          title={artwork.title}
        >
        {hasImageError ? (
          <div 
            className={cn(
              "w-full flex items-center justify-center rounded-lg bg-muted",
              aspectRatioClass
            )}
          >
            <div className="text-center p-8">
              <ImageOff className="w-16 h-16 mx-auto text-muted-foreground/50 mb-4" />
              <h3 className="text-xl font-medium text-muted-foreground">{artwork.title}</h3>
              <p className="text-sm text-muted-foreground mt-2">La imagen no está disponible</p>
            </div>
          </div>
        ) : (
          <div 
            className={cn(
              "relative w-full overflow-hidden rounded-lg",
              aspectRatioClass,
              isImageLoaded ? "opacity-100" : "opacity-50"
            )}
            onContextMenu={handleContextMenu}
          >
            <img
              src={pageImageSrc}
              srcSet={pageImageSrcSet}
              sizes="(min-width: 768px) 50vw, 100vw"
              alt={artworkAltText}
              decoding="async"
              fetchPriority="high"
              className={cn(
                "w-full h-full object-cover transition-opacity duration-700",
                artwork.orientation === 'landscape' ? "object-contain" : "object-cover"
              )}
              onError={() => setFailedSrc(pageImageSrc)}
              onLoad={() => setLoadedSrc(pageImageSrc)}
              draggable="false"
            />
          </div>
        )}
        </RoomViewToggle>
      </div>
      
      {/* Details */}
      <div className="space-y-6 px-4 md:px-0">
        <div>
          <div className="flex items-start justify-between gap-4 mb-2">
            <h1 className="font-serif text-3xl md:text-4xl font-medium text-primary">
              {artwork.title}
            </h1>
            <Badge variant={type === 'original' ? 'default' : 'secondary'} className="shrink-0">
              {type === 'original' ? 'Original' : 'Lámina'}
            </Badge>
          </div>
          {artwork.subtitle && (
            <p className="text-xl text-muted-foreground">{artwork.subtitle}</p>
          )}
        </div>

        {/* Price */}
        {price && (
          <div className="py-4 border-y border-border">
            <p className="text-3xl font-medium text-primary">
              {price.toLocaleString('es-ES')} €
            </p>
            {!isAvailable && type === 'original' && (
              <p className="text-sm text-destructive mt-1">Original vendido</p>
            )}
          </div>
        )}

        {type === 'print' && artwork.printDetails ? (
          <section aria-labelledby="print-details-title">
            <h2 id="print-details-title" className="sr-only">Sobre esta lámina</h2>
            <PrintDetailsText text={artwork.printDetails} />
          </section>
        ) : (
          artwork.description && (
            <p className="text-muted-foreground leading-relaxed">
              {artwork.description}
            </p>
          )
        )}
        
        {/* WhatsApp CTA */}
        <Button 
          asChild 
          size="lg" 
          className="w-full bg-[#25D366] hover:bg-[#20BA5A] text-white"
          disabled={!isAvailable && type === 'original'}
        >
          <a href={whatsappLink} target="_blank" rel="noopener noreferrer">
            <MessageCircle className="mr-2 h-5 w-5" />
            Contactar por WhatsApp
          </a>
        </Button>

        <p className="text-xs text-muted-foreground text-center">
          Al hacer clic serás redirigido a WhatsApp para consultar sobre esta obra.
        </p>

        {/* Details */}
        <div className="pt-4 border-t border-border">
          <h2 className="font-serif text-lg font-medium mb-3">Detalles</h2>
          <dl className="grid grid-cols-2 gap-2 text-sm">
            <dt className="text-muted-foreground">Colección:</dt>
            <dd>{artwork.collection}</dd>
            
            {artwork.year && (
              <>
                <dt className="text-muted-foreground">Año:</dt>
                <dd>{artwork.year}</dd>
              </>
            )}
            
            {artwork.technique && (
              <>
                <dt className="text-muted-foreground">Técnica:</dt>
                <dd>{artwork.technique}</dd>
              </>
            )}
            
            {type === 'print' ? (
              <>
                {artwork.printDimensions && (
                  <>
                    <dt className="text-muted-foreground">Tamaño de la lámina:</dt>
                    <dd>{artwork.printDimensions}</dd>
                  </>
                )}
                {artwork.dimensions && (
                  <>
                    <dt className="text-muted-foreground">Cuadro original:</dt>
                    <dd>{artwork.dimensions}</dd>
                  </>
                )}
              </>
            ) : (
              artwork.dimensions && (
                <>
                  <dt className="text-muted-foreground">Dimensiones:</dt>
                  <dd>{artwork.dimensions}</dd>
                </>
              )
            )}
          </dl>
        </div>
      </div>
    </div>
  );
};

export default StoreArtworkDetail;
