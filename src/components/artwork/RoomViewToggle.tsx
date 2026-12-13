import { useState, type ReactNode } from "react";
import { Frame, Sofa } from "lucide-react";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { ROOM_VIEW_ENABLED } from "@/config/features";
import { parseDimensions } from "@/utils/artwork/dimensions";
import { resizedImageUrl } from "@/utils/artwork/imageUrls";
import RoomPreview from "./RoomPreview";

interface RoomViewToggleProps {
  /** The artwork view the page already shows. */
  children: ReactNode;
  imageUrl: string;
  dimensions?: string | null;
  title: string;
}

/**
 * Lets the visitor switch between the painting itself and the painting on a
 * wall at real scale. Renders just `children` when the feature is off or the
 * dimensions cannot be read, so pages look exactly as before.
 */
const RoomViewToggle = ({ children, imageUrl, dimensions, title }: RoomViewToggleProps) => {
  const [view, setView] = useState<"artwork" | "room">("artwork");
  const size = ROOM_VIEW_ENABLED ? parseDimensions(dimensions) : null;

  if (!size || !imageUrl) return <>{children}</>;

  return (
    <div className="space-y-3">
      <ToggleGroup
        type="single"
        value={view}
        onValueChange={(value) => value && setView(value as "artwork" | "room")}
        className="justify-start"
        aria-label="Cómo ver la obra"
      >
        <ToggleGroupItem value="artwork" size="sm" aria-label="Ver la obra">
          <Frame className="mr-2 h-4 w-4" aria-hidden="true" />
          Obra
        </ToggleGroupItem>
        <ToggleGroupItem value="room" size="sm" aria-label="Ver la obra a escala en una pared">
          <Sofa className="mr-2 h-4 w-4" aria-hidden="true" />
          En una pared
        </ToggleGroupItem>
      </ToggleGroup>

      {view === "room" ? (
        // A painting drawn at most a few hundred pixels wide never needs the
        // multi-megabyte original.
        <RoomPreview imageUrl={resizedImageUrl(imageUrl, 800)} size={size} title={title} />
      ) : (
        children
      )}
    </div>
  );
};

export default RoomViewToggle;
