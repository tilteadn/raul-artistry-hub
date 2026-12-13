import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";

interface ArtworkViewerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  src: string;
  alt: string;
  title: string;
}

/**
 * Full-screen view of an artwork's original image.
 *
 * Opens fitted to the screen; a click toggles 1:1 (one image pixel per
 * screen pixel), scrollable, to look at the detail of the original file.
 */
const ArtworkViewer = ({ open, onOpenChange, src, alt, title }: ArtworkViewerProps) => {
  const [actualSize, setActualSize] = useState(false);

  useEffect(() => {
    if (!open) setActualSize(false);
  }, [open]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="block max-w-none w-screen h-[100dvh] p-0 border-0 rounded-none sm:rounded-none bg-black/95 [&>button:last-child]:hidden"
        onContextMenu={(e) => e.preventDefault()}
      >
        <DialogTitle className="sr-only">{title}</DialogTitle>
        <DialogDescription className="sr-only">
          Imagen a pantalla completa. Pulsa sobre ella para verla a tamaño real.
        </DialogDescription>

        <div
          className={
            actualSize
              ? "w-full h-full overflow-auto"
              : "w-full h-full flex items-center justify-center p-2 sm:p-6"
          }
        >
          <img
            src={src}
            alt={alt}
            draggable={false}
            onClick={() => setActualSize((v) => !v)}
            className={
              actualSize
                ? "max-w-none cursor-zoom-out mx-auto"
                : "max-w-full max-h-full object-contain cursor-zoom-in"
            }
            // 1:1 with the file, not with CSS pixels, so high-density
            // screens also show every pixel of the original.
            style={actualSize ? { zoom: 1 / (window.devicePixelRatio || 1) } : undefined}
          />
        </div>

        <DialogClose
          className="absolute top-3 right-3 rounded-full bg-black/60 p-2 text-white hover:bg-black/80 focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
          aria-label="Cerrar"
        >
          <X className="h-5 w-5" />
        </DialogClose>
        <p className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-black/60 px-3 py-1 text-xs text-white/80">
          {actualSize ? "Tamaño real · pulsa para ajustar" : "Pulsa la imagen para verla a tamaño real"}
        </p>
      </DialogContent>
    </Dialog>
  );
};

export default ArtworkViewer;
