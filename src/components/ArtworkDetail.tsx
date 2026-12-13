
import { useState, useEffect } from "react";
import { ImageOff } from "lucide-react";
import { Artwork } from "@/types/artwork";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { getImageUrl } from "@/utils/artwork/artworkService";
import { getAspectRatioClass } from "@/utils/artwork/imageUtils";
import ArtworkViewer from "@/components/ArtworkViewer";
import RoomViewToggle from "@/components/artwork/RoomViewToggle";
import { DETAIL_WIDTHS, resizedImageUrl, storageSrcSet } from "@/utils/artwork/imageUrls";

interface ArtworkDetailProps {
  artwork: Artwork;
  loading?: boolean;
}

const ArtworkDetail = ({ artwork, loading = false }: ArtworkDetailProps) => {
  const [viewerOpen, setViewerOpen] = useState(false);

  // The original file: what the full-screen viewer shows.
  const imageUrlString = artwork ? getImageUrl(artwork.imageUrl) : '';
  // The page itself shows a copy sized for the screen (the originals are
  // several megabytes); the browser picks the width from srcSet.
  const pageImageSrc = resizedImageUrl(imageUrlString, 1280);
  const pageImageSrcSet = storageSrcSet(imageUrlString, DETAIL_WIDTHS);

  // Placeholder shape while the image loads; once loaded the image keeps its
  // own proportions (never cropped).
  const aspectRatioClass = artwork ? getAspectRatioClass(artwork.orientation) : 'aspect-[3/4]';

  const handleContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    return false;
  };

  // Load and error are remembered per image URL, so moving to another
  // artwork starts from "loading" without an effect racing a cached image's
  // onLoad. (The original used to be preloaded here too, which downloaded
  // the full-size file on every visit.)
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const isImageLoaded = loadedSrc === pageImageSrc;
  const hasImageError = failedSrc === pageImageSrc;

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && (e.key === 's' || e.key === 'u')) {
        e.preventDefault();
        return false;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const fallbackBgColor = artwork?.id ? 
    `hsl(${parseInt(artwork.id) * 60 % 360}, 70%, 80%)` : 
    "hsl(200, 70%, 80%)";

  if (loading) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 gap-8 animate-fade-in">
        <div className="w-full aspect-[3/4] md:sticky md:top-24">
          <Skeleton className="w-full h-full" />
        </div>
        <div className="space-y-6 px-4 md:px-0">
          <Skeleton className="h-12 w-3/4" />
          <Skeleton className="h-6 w-1/2" />
          <div className="space-y-2 mt-8">
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-2/3" />
          </div>
          <div className="space-y-2 pt-4">
            <Skeleton className="h-6 w-1/3" />
            <Skeleton className="h-4 w-1/4" />
            <Skeleton className="h-4 w-1/4" />
            <Skeleton className="h-4 w-1/4" />
          </div>
        </div>
      </div>
    );
  }

  if (!artwork) {
    return (
      <div className="text-center py-20">
        <p className="text-muted-foreground">No se encontró la obra.</p>
      </div>
    );
  }

  const artworkAltText = `${artwork.title}${artwork.subtitle ? ` - ${artwork.subtitle}` : ''}${artwork.technique ? ` (${artwork.technique})` : ''}${artwork.year ? ` (${artwork.year})` : ''} - Obra de Raúl Álvarez`;

  return (
    <div className="grid grid-cols-1 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] gap-8 animate-fade-in">
      <div className="w-full md:sticky md:top-24 h-fit">
        <RoomViewToggle imageUrl={imageUrlString} dimensions={artwork.dimensions} title={artwork.title}>
        {hasImageError ? (
          <div 
            className={cn(
              "w-full flex items-center justify-center rounded-lg",
              aspectRatioClass
            )}
            style={{ backgroundColor: fallbackBgColor }}
          >
            <div className="text-center p-8">
              <ImageOff className="w-16 h-16 mx-auto text-primary/20 mb-4" aria-hidden="true" />
              <h3 className="text-xl font-medium text-primary/60">{artwork.title}</h3>
              <p className="text-sm text-primary/60 mt-2">La imagen no está disponible</p>
            </div>
          </div>
        ) : (
          <>
            <button
              type="button"
              onClick={() => setViewerOpen(true)}
              onContextMenu={handleContextMenu}
              aria-label={`Ver «${artwork.title}» a pantalla completa`}
              className={cn(
                "group relative block w-full overflow-hidden rounded-lg cursor-zoom-in focus:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                !isImageLoaded && cn(aspectRatioClass, "bg-secondary")
              )}
            >
              {/* The original file, whole: object-contain and its own aspect
                  ratio, so no part of the painting is cropped. */}
              <img
                src={pageImageSrc}
                srcSet={pageImageSrcSet}
                sizes="(min-width: 768px) 60vw, 100vw"
                alt={artworkAltText}
                decoding="async"
                fetchPriority="high"
                className={cn(
                  "mx-auto w-auto h-auto max-w-full max-h-[85vh] object-contain transition-opacity duration-700",
                  isImageLoaded ? "opacity-100" : "opacity-0 absolute inset-0"
                )}
                onError={() => setFailedSrc(pageImageSrc)}
                onLoad={() => setLoadedSrc(pageImageSrc)}
                draggable="false"
              />
              {isImageLoaded && (
                <span className="pointer-events-none absolute bottom-3 right-3 rounded-full bg-black/55 px-3 py-1 text-xs text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                  Ampliar
                </span>
              )}
            </button>
            <ArtworkViewer
              open={viewerOpen}
              onOpenChange={setViewerOpen}
              src={imageUrlString}
              alt={artworkAltText}
              title={artwork.title}
            />
          </>
        )}
        </RoomViewToggle>
      </div>
      
      <div className="space-y-6 px-4 md:px-0">
        <h1 className="font-serif text-3xl md:text-4xl font-medium text-primary">
          {artwork.title}
        </h1>
        <p className="text-xl text-muted-foreground">{artwork.subtitle}</p>
        
        {artwork.description && (
          <p className="text-muted-foreground leading-relaxed">
            {artwork.description}
          </p>
        )}
        
        <div className="pt-4 border-t border-border">
          <h2 className="font-serif text-lg font-medium mb-2">Detalles</h2>
          <dl className="grid grid-cols-2 gap-2 text-sm">
            <dt className="text-muted-foreground">Colección:</dt>
            <dd>{artwork.collection}</dd>
            
            {artwork.orientation && (
              <>
                <dt className="text-muted-foreground">Orientación:</dt>
                <dd className="capitalize">{artwork.orientation}</dd>
              </>
            )}
            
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
            
            {artwork.dimensions && (
              <>
                <dt className="text-muted-foreground">Dimensiones:</dt>
                <dd>{artwork.dimensions}</dd>
              </>
            )}
          </dl>
        </div>
      </div>
    </div>
  );
};

export default ArtworkDetail;
