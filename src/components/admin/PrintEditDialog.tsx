import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { Artwork } from "@/types/artwork";
import { getImageUrl } from "@/utils/artwork/artworkService";
import { parsePrice } from "@/utils/store/price";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export interface PrintFields {
  forSale: boolean;
  price: number | null;
  dimensions: string | null;
  details: string | null;
}

interface PrintEditDialogProps {
  /** The artwork whose print is being edited; null closes the dialog. */
  artwork: Artwork | null;
  onOpenChange: (open: boolean) => void;
  onSave: (fields: PrintFields) => Promise<boolean>;
}

/**
 * Characteristics of an artwork's print (lámina): whether it is sold, its
 * price, its size (a reproduction is not the size of the painting) and free
 * details such as paper or edition.
 */
const PrintEditDialog = ({ artwork, onOpenChange, onSave }: PrintEditDialogProps) => {
  const [forSale, setForSale] = useState(false);
  const [price, setPrice] = useState("");
  const [dimensions, setDimensions] = useState("");
  const [details, setDetails] = useState("");
  const [priceError, setPriceError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!artwork) return;
    // Opening "Editar lámina" on an artwork without one is how you add it.
    setForSale(true);
    setPrice(artwork.printPrice?.toString() ?? "");
    setDimensions(artwork.printDimensions ?? "");
    setDetails(artwork.printDetails ?? "");
    setPriceError(null);
  }, [artwork]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parsePrice(price);
    if (parsed === undefined) {
      setPriceError("Escribe solo el número, por ejemplo 35 o 35,50.");
      return;
    }
    setPriceError(null);
    setSaving(true);
    await onSave({
      forSale,
      price: parsed,
      dimensions: dimensions.trim() || null,
      details: details.trim() || null,
    });
    setSaving(false);
  };

  return (
    <Dialog open={!!artwork} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg max-h-[90dvh] overflow-y-auto">
        {artwork && (
          <form onSubmit={submit} className="space-y-5">
            <DialogHeader>
              <DialogTitle className="font-serif">Lámina de «{artwork.title}»</DialogTitle>
              <DialogDescription>
                {artwork.dimensions
                  ? `El cuadro original mide ${artwork.dimensions}. Indica el tamaño de la lámina.`
                  : "Indica el tamaño de la lámina."}
              </DialogDescription>
            </DialogHeader>

            <div className="flex items-center gap-4">
              <img
                src={getImageUrl(artwork.thumbnailUrl || artwork.imageUrl)}
                alt=""
                className="h-20 w-20 rounded object-cover bg-muted shrink-0"
              />
              <div className="flex items-center justify-between gap-3 flex-1 rounded-md border p-3">
                <Label htmlFor="print-for-sale" className="text-base">
                  Lámina a la venta
                </Label>
                <Switch id="print-for-sale" checked={forSale} onCheckedChange={setForSale} />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="print-price">Precio</Label>
                <div className="relative">
                  <Input
                    id="print-price"
                    inputMode="decimal"
                    placeholder="A consultar"
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                    aria-invalid={!!priceError}
                    aria-describedby={priceError ? "print-price-error" : undefined}
                    className="h-12 pr-8 text-base"
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground pointer-events-none">
                    €
                  </span>
                </div>
                {priceError && (
                  <p id="print-price-error" role="alert" className="text-sm text-destructive">
                    {priceError}
                  </p>
                )}
              </div>
              <div className="space-y-2">
                <Label htmlFor="print-dimensions">Tamaño de la lámina</Label>
                <Input
                  id="print-dimensions"
                  placeholder="30x40 cm"
                  value={dimensions}
                  onChange={(e) => setDimensions(e.target.value)}
                  className="h-12 text-base"
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="print-details">Detalles</Label>
              <Textarea
                id="print-details"
                placeholder="Papel de algodón 300 g, edición limitada de 50, firmada y numerada…"
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                rows={3}
                className="text-base"
              />
            </div>

            <DialogFooter className="gap-2 sm:gap-0">
              <Button type="button" variant="outline" className="h-11" onClick={() => onOpenChange(false)}>
                Cancelar
              </Button>
              <Button type="submit" className="h-11" disabled={saving}>
                {saving && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                Guardar lámina
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
};

export default PrintEditDialog;
