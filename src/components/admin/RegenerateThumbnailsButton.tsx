import { useState } from "react";
import { Images, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  getThumbnailSources,
  regenerateThumbnail,
  ThumbnailSource,
} from "@/utils/artwork/supabaseArtworkService";

const CONCURRENCY = 3;

/**
 * Rebuilds the grid thumbnails from the untouched originals with the current
 * settings (larger, Display P3). Artworks already rebuilt are skipped, so an
 * interrupted run just resumes.
 */
const RegenerateThumbnailsButton = ({ onDone }: { onDone?: () => void }) => {
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState<ThumbnailSource[] | null>(null);
  const [running, setRunning] = useState(false);
  const [done, setDone] = useState(0);
  const [failed, setFailed] = useState<string[]>([]);

  const openDialog = async () => {
    setOpen(true);
    setPending(null);
    setDone(0);
    setFailed([]);
    try {
      const all = await getThumbnailSources();
      setPending(all.filter((a) => !a.upToDate));
    } catch (e) {
      toast.error("No se pudieron cargar las obras", {
        description: e instanceof Error ? e.message : undefined,
      });
      setOpen(false);
    }
  };

  const run = async () => {
    if (!pending) return;
    setRunning(true);
    const queue = [...pending];
    const errors: string[] = [];
    const worker = async () => {
      for (let next = queue.shift(); next; next = queue.shift()) {
        try {
          await regenerateThumbnail(next);
        } catch (e) {
          console.error(`Thumbnail for "${next.title}" failed:`, e);
          errors.push(next.title);
        }
        setDone((n) => n + 1);
      }
    };
    await Promise.all(Array.from({ length: CONCURRENCY }, worker));
    setFailed(errors);
    setRunning(false);
    onDone?.();
    if (errors.length === 0) {
      toast.success("Miniaturas regeneradas");
      setOpen(false);
    }
  };

  const total = pending?.length ?? 0;

  return (
    <>
      <Button variant="outline" onClick={openDialog}>
        <Images className="mr-2 h-4 w-4" />
        Regenerar miniaturas
      </Button>

      <Dialog open={open} onOpenChange={(o) => !running && setOpen(o)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Regenerar miniaturas</DialogTitle>
            <DialogDescription>
              Vuelve a crear las miniaturas de las parrillas a partir de las imágenes originales, con
              más resolución y conservando el color. Los originales no se tocan.
            </DialogDescription>
          </DialogHeader>

          {pending === null ? (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" /> Buscando obras…
            </div>
          ) : total === 0 ? (
            <p className="text-sm">Todas las miniaturas están al día.</p>
          ) : (
            <div className="space-y-3">
              <p className="text-sm">
                {running || done > 0 ? `${done} de ${total} obras` : `${total} obras por regenerar.`}
                {!running && done === 0 && " Tarda unos minutos; no cierres la página mientras tanto."}
              </p>
              {(running || done > 0) && <Progress value={(done / total) * 100} />}
              {failed.length > 0 && (
                <p role="alert" className="text-sm text-destructive">
                  No se pudieron regenerar {failed.length}: {failed.join(", ")}. Vuelve a pulsar para
                  reintentarlas.
                </p>
              )}
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" disabled={running} onClick={() => setOpen(false)}>
              Cerrar
            </Button>
            {total > 0 && done === 0 && (
              <Button onClick={run} disabled={running}>
                {running && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Regenerar
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
};

export default RegenerateThumbnailsButton;
