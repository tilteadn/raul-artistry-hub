import { useEffect, useId, useState } from "react";
import { Loader2 } from "lucide-react";
import { paintingSizeForImage, type PaintingSize } from "@/utils/artwork/dimensions";
import { ROOM_SCENE, type RoomScene } from "@/config/roomScene";

interface RoomPreviewProps {
  imageUrl: string;
  size: PaintingSize;
  title: string;
  /** The room photo to use; defaults to ROOM_SCENE. */
  scene?: RoomScene | null;
}

/**
 * Where the painting goes on the room photo, as percentages of the photo so
 * it scales with the page. Null when it would not fit on the free wall.
 */
export const photoPlacement = (scene: RoomScene, widthCm: number, heightCm: number) => {
  const w = widthCm * scene.pxPerCm;
  const h = heightCm * scene.pxPerCm;
  const left = scene.paintingCenterX - w / 2;
  const top = scene.paintingBottomY - h;
  if (left < scene.wall.left || left + w > scene.wall.right || top < scene.wall.top) return null;
  return {
    left: (left / scene.width) * 100,
    top: (top / scene.height) * 100,
    width: (w / scene.width) * 100,
    height: (h / scene.height) * 100,
  };
};

// Everything below is in centimetres: the SVG's viewBox is the wall, so the
// painting and the furniture keep their real proportions whatever the screen.
//
// The scene is a quiet, gallery-like living room: warm plaster wall washed by
// a soft light on the painting, light oak floor, a low cream bouclé sofa on
// walnut legs and a travertine side table. Furniture stays in the same muted
// tones as the site so the painting is the only strong colour.
const SOFA = {
  width: 200,
  height: 74, // top of the back cushions
  seatHeight: 41,
  armHeight: 56,
  armWidth: 17,
  legHeight: 11,
};
const TABLE = { width: 40, height: 48, gap: 14 };
const FLOOR = 22; // band of floor visible under the wall
const SKIRTING = 7;
const GAP_ABOVE_SOFA = 22; // usual hanging gap between sofa back and frame
const TOP_MARGIN = 28;
const MIN_WALL_WIDTH = 330;

export const roomLayout = (widthCm: number, heightCm: number) => {
  const neededHeight = FLOOR + SOFA.height + GAP_ABOVE_SOFA + heightCm + TOP_MARGIN;
  const wallWidth = Math.max(
    MIN_WALL_WIDTH,
    widthCm * 1.7,
    neededHeight * 1.5,
    // Room for the side table on the right of the sofa.
    SOFA.width + 2 * (TABLE.gap + TABLE.width + 20),
  );
  const wallHeight = wallWidth / 1.5;
  const floorY = wallHeight - FLOOR;
  const sofaTop = floorY - SOFA.height;
  const sofaX = (wallWidth - SOFA.width) / 2;
  // Hung centred above the sofa, at the usual gap above its back.
  const paintingBottom = sofaTop - GAP_ABOVE_SOFA;
  return {
    wallWidth,
    wallHeight,
    floorY,
    sofaX,
    sofaTop,
    tableX: sofaX + SOFA.width + TABLE.gap,
    paintingX: (wallWidth - widthCm) / 2,
    paintingY: paintingBottom - heightCm,
  };
};

// "40,5", "54": the sizes as written, Spanish decimal comma.
const formatCm = (n: number) => `${Math.round(n * 10) / 10}`.replace(".", ",");

const FABRIC = { base: "#ebe5db", light: "#f4f0ea", shade: "#dcd4c7", deep: "#cbc1b2" };
const WALNUT = "#5b3f2e";

/** Low, softly rounded bouclé sofa, front elevation, 2 m wide. */
const Sofa = ({ x, floor, ids }: { x: number; floor: number; ids: Ids }) => {
  const s = SOFA;
  const innerX = x + s.armWidth;
  const innerW = s.width - 2 * s.armWidth;
  const cushionW = innerW / 2;
  const baseTop = floor - s.legHeight - 15;
  const seatTop = floor - s.seatHeight;
  const leg = (cx: number, lean: number) => (
    <path
      d={`M ${cx - 2.2} ${floor - s.legHeight} L ${cx + 2.2} ${floor - s.legHeight} L ${cx + 1.1 + lean} ${floor} L ${cx - 1.1 + lean} ${floor} Z`}
      fill={WALNUT}
    />
  );

  return (
    <g aria-hidden="true">
      {/* Contact shadow on the floor. */}
      <ellipse cx={x + s.width / 2} cy={floor + 1} rx={s.width * 0.52} ry={3.2} fill="#3a2a1c" opacity={0.22} filter={`url(#${ids.blur})`} />

      {leg(x + 14, -1.2)}
      {leg(x + s.width - 14, 1.2)}
      {leg(x + s.width * 0.36, -0.4)}
      {leg(x + s.width * 0.64, 0.4)}

      <g filter={`url(#${ids.fabric})`}>
        {/* Frame behind the cushions, seen between them. */}
        <rect x={innerX - 2} y={floor - s.height + 8} width={innerW + 4} height={s.height - s.legHeight - 12} rx={10} fill={FABRIC.deep} />

        {/* Back cushions. */}
        {[0, 1].map((i) => (
          <rect
            key={`back-${i}`}
            x={innerX + i * cushionW + 0.6}
            y={floor - s.height}
            width={cushionW - 1.2}
            height={s.height - s.seatHeight + 6}
            rx={11}
            fill={`url(#${ids.cushion})`}
          />
        ))}

        {/* Base. */}
        <rect x={x + 1} y={baseTop} width={s.width - 2} height={15} rx={5} fill={FABRIC.shade} />

        {/* Seat cushions. */}
        {[0, 1].map((i) => (
          <rect
            key={`seat-${i}`}
            x={innerX + i * cushionW + 0.5}
            y={seatTop}
            width={cushionW - 1}
            height={baseTop - seatTop + 3}
            rx={5.5}
            fill={`url(#${ids.seat})`}
          />
        ))}

        {/* Rounded arms. */}
        {[x, x + s.width - s.armWidth].map((ax, i) => (
          <rect
            key={`arm-${i}`}
            x={ax}
            y={floor - s.armHeight}
            width={s.armWidth}
            height={s.armHeight - s.legHeight}
            rx={8.5}
            fill={`url(#${ids.arm})`}
          />
        ))}
      </g>

      {/* A single camel cushion, slightly turned: the only accent. */}
      <g transform={`rotate(-9 ${x + s.width - 44} ${seatTop - 16})`}>
        <rect x={x + s.width - 62} y={seatTop - 33} width={36} height={34} rx={9} fill="#b88a5e" filter={`url(#${ids.fabric})`} />
        <rect x={x + s.width - 62} y={seatTop - 33} width={36} height={34} rx={9} fill="url(#room-cushion-sheen)" opacity={0.35} />
      </g>
    </g>
  );
};

/** Travertine side table with a dark ceramic vase and an olive branch. */
const SideTable = ({ x, floor, ids }: { x: number; floor: number; ids: Ids }) => {
  const t = TABLE;
  const top = floor - t.height;
  const vaseX = x + t.width / 2;
  const vaseBottom = top;
  return (
    <g aria-hidden="true">
      <ellipse cx={x + t.width / 2} cy={floor + 0.8} rx={t.width * 0.55} ry={2} fill="#3a2a1c" opacity={0.2} filter={`url(#${ids.blur})`} />
      <rect x={x} y={top} width={t.width} height={t.height} rx={2.5} fill={`url(#${ids.stone})`} />
      {/* Travertine veins. */}
      {[0.22, 0.41, 0.63, 0.82].map((f, i) => (
        <path
          key={i}
          d={`M ${x + 1} ${top + t.height * f} q ${t.width * 0.3} ${i % 2 ? 1.2 : -1} ${t.width - 2} ${i % 2 ? -0.6 : 0.8}`}
          stroke="#c9b89d"
          strokeWidth={0.45}
          fill="none"
          opacity={0.7}
        />
      ))}

      {/* Olive branch. */}
      <g stroke="#6f6a55" strokeWidth={0.5} fill="none" strokeLinecap="round">
        <path d={`M ${vaseX} ${vaseBottom - 18} C ${vaseX - 3} ${vaseBottom - 34}, ${vaseX - 10} ${vaseBottom - 46}, ${vaseX - 16} ${vaseBottom - 56}`} />
        <path d={`M ${vaseX + 1} ${vaseBottom - 18} C ${vaseX + 4} ${vaseBottom - 32}, ${vaseX + 9} ${vaseBottom - 40}, ${vaseX + 14} ${vaseBottom - 47}`} />
      </g>
      {[
        [-3.5, 30, -30], [-7, 39, 25], [-11, 47, -35], [-15, 54, 20], [-1.5, 25, 35],
        [3.5, 28, 30], [7, 35, -25], [10.5, 41, 35], [13.5, 46, -20],
      ].map(([dx, dy, rot], i) => (
        <ellipse
          key={i}
          cx={vaseX + dx}
          cy={vaseBottom - dy}
          rx={2.6}
          ry={0.8}
          fill={i % 3 ? "#8a9273" : "#a3a98c"}
          transform={`rotate(${rot} ${vaseX + dx} ${vaseBottom - dy})`}
        />
      ))}

      {/* Vase. */}
      <path
        d={`M ${vaseX - 2.4} ${vaseBottom - 20}
            C ${vaseX - 2.4} ${vaseBottom - 15}, ${vaseX - 7.5} ${vaseBottom - 13}, ${vaseX - 7.5} ${vaseBottom - 6}
            C ${vaseX - 7.5} ${vaseBottom - 1.5}, ${vaseX - 5} ${vaseBottom}, ${vaseX} ${vaseBottom}
            C ${vaseX + 5} ${vaseBottom}, ${vaseX + 7.5} ${vaseBottom - 1.5}, ${vaseX + 7.5} ${vaseBottom - 6}
            C ${vaseX + 7.5} ${vaseBottom - 13}, ${vaseX + 2.4} ${vaseBottom - 15}, ${vaseX + 2.4} ${vaseBottom - 20} Z`}
        fill={`url(#${ids.vase})`}
      />
    </g>
  );
};

type Ids = Record<"wall" | "light" | "floor" | "blur" | "fabric" | "cushion" | "seat" | "arm" | "stone" | "vase" | "art", string>;

/**
 * The painting drawn to scale on a wall above a 2 m sofa, so a buyer can see
 * how big it really is. Shown on artwork pages when the dimensions can be
 * read (see ROOM_VIEW_ENABLED in src/config/features.ts).
 */
const RoomPreview = ({ imageUrl, size, title, scene = ROOM_SCENE }: RoomPreviewProps) => {
  const [natural, setNatural] = useState<{ w: number; h: number } | null>(null);
  const [failed, setFailed] = useState(false);
  // Gradient and filter ids must be unique in the document.
  const uid = useId().replace(/:/g, "");
  const ids = Object.fromEntries(
    ["wall", "light", "floor", "blur", "fabric", "cushion", "seat", "arm", "stone", "vase", "art"].map((k) => [k, `room-${k}-${uid}`]),
  ) as Ids;

  useEffect(() => {
    setNatural(null);
    setFailed(false);
    const img = new Image();
    img.onload = () => setNatural({ w: img.naturalWidth, h: img.naturalHeight });
    img.onerror = () => setFailed(true);
    img.src = imageUrl;
  }, [imageUrl]);

  if (failed) {
    return (
      <div className="flex aspect-[3/2] w-full items-center justify-center rounded-lg bg-secondary text-sm text-muted-foreground">
        No se pudo cargar la imagen
      </div>
    );
  }

  if (!natural) {
    return (
      <div className="flex aspect-[3/2] w-full items-center justify-center rounded-lg bg-secondary">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" aria-hidden="true" />
      </div>
    );
  }

  const { widthCm, heightCm } = paintingSizeForImage(size, natural.w, natural.h);
  const l = roomLayout(widthCm, heightCm);
  // Captions repeat the stated size, in the image's orientation; the drawing
  // follows the photo's proportions, which can be a centimetre or two off.
  const landscape = widthCm >= heightCm;
  const statedW = formatCm(landscape ? size.longCm : size.shortCm);
  const statedH = formatCm(landscape ? size.shortCm : size.longCm);

  const placement = scene ? photoPlacement(scene, widthCm, heightCm) : null;
  if (scene && placement) {
    return (
      <figure className="w-full">
        <div
          className="relative w-full overflow-hidden rounded-lg bg-secondary"
          style={{ aspectRatio: `${scene.width} / ${scene.height}` }}
          role="img"
          aria-label={`«${title}», de ${statedW} × ${statedH} cm, colgado en un salón sobre ${scene.reference}`}
        >
          <img src={scene.src} alt="" className="absolute inset-0 h-full w-full" draggable="false" />
          <img
            src={imageUrl}
            alt=""
            draggable="false"
            className="absolute"
            style={{
              left: `${placement.left}%`,
              top: `${placement.top}%`,
              width: `${placement.width}%`,
              height: `${placement.height}%`,
              // A canvas hanging a few cm off the wall, lit from above.
              boxShadow: "0 0.6em 1.2em -0.3em rgba(30, 22, 15, 0.45), 0 0.15em 0.3em rgba(30, 22, 15, 0.25)",
            }}
          />
        </div>
        <figcaption className="mt-3 text-center font-serif text-sm italic text-muted-foreground">
          A escala: obra de {statedW} × {statedH} cm sobre {scene.reference}
        </figcaption>
      </figure>
    );
  }

  const lightCx = l.paintingX + widthCm / 2;
  const lightCy = l.paintingY + heightCm / 2;
  const lightR = Math.max(widthCm, heightCm) * 1.25 + 40;

  return (
    <figure className="w-full">
      <svg
        viewBox={`0 0 ${l.wallWidth} ${l.wallHeight}`}
        className="block w-full rounded-lg"
        role="img"
        aria-label={`«${title}», de ${statedW} × ${statedH} cm, colgado sobre un sofá de 2 metros`}
      >
        <defs>
          <linearGradient id={ids.wall} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#e9e3d9" />
            <stop offset="1" stopColor="#ddd5c8" />
          </linearGradient>
          {/* Gallery wash: a soft pool of light on the painting. */}
          <radialGradient id={ids.light} cx={lightCx} cy={lightCy} r={lightR} gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#fffdf8" stopOpacity={0.75} />
            <stop offset="0.45" stopColor="#fffaf0" stopOpacity={0.3} />
            <stop offset="1" stopColor="#fffaf0" stopOpacity={0} />
          </radialGradient>
          <linearGradient id={ids.floor} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#c4a888" />
            <stop offset="1" stopColor="#d6bea0" />
          </linearGradient>
          <linearGradient id={ids.cushion} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={FABRIC.light} />
            <stop offset="1" stopColor={FABRIC.shade} />
          </linearGradient>
          <linearGradient id={ids.seat} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={FABRIC.light} />
            <stop offset="0.6" stopColor={FABRIC.base} />
            <stop offset="1" stopColor={FABRIC.shade} />
          </linearGradient>
          <linearGradient id={ids.arm} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor={FABRIC.shade} />
            <stop offset="0.5" stopColor={FABRIC.light} />
            <stop offset="1" stopColor={FABRIC.shade} />
          </linearGradient>
          <linearGradient id="room-cushion-sheen" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#fff" />
            <stop offset="1" stopColor="#fff" stopOpacity={0} />
          </linearGradient>
          <linearGradient id={ids.stone} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#dccfba" />
            <stop offset="0.45" stopColor="#eadfcd" />
            <stop offset="1" stopColor="#d3c4ac" />
          </linearGradient>
          <linearGradient id={ids.vase} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#2c2824" />
            <stop offset="0.4" stopColor="#57504a" />
            <stop offset="1" stopColor="#25211e" />
          </linearGradient>
          <filter id={ids.blur} x="-20%" y="-200%" width="140%" height="500%">
            <feGaussianBlur stdDeviation="1.6" />
          </filter>
          {/* Bouclé: fine noise lightly darkening the fabric. */}
          <filter id={ids.fabric} x="0" y="0" width="100%" height="100%">
            <feTurbulence type="fractalNoise" baseFrequency="1.6" numOctaves={2} seed={4} result="noise" />
            <feColorMatrix in="noise" type="matrix" values="0 0 0 0 0.35  0 0 0 0 0.3  0 0 0 0 0.25  0 0 0 0.16 0" result="grain" />
            <feComposite in="grain" in2="SourceGraphic" operator="in" result="grainIn" />
            <feMerge>
              <feMergeNode in="SourceGraphic" />
              <feMergeNode in="grainIn" />
            </feMerge>
          </filter>
          {/* Canvas hanging a few cm off the wall. */}
          <filter id={ids.art} x="-15%" y="-15%" width="130%" height="140%">
            <feDropShadow dx="0" dy="2.2" stdDeviation="2.2" floodColor="#2b2017" floodOpacity={0.32} />
          </filter>
        </defs>

        {/* Wall, light, skirting and floor. */}
        <rect width={l.wallWidth} height={l.floorY} fill={`url(#${ids.wall})`} />
        <rect width={l.wallWidth} height={l.floorY} fill={`url(#${ids.light})`} />
        <rect y={l.floorY - SKIRTING} width={l.wallWidth} height={SKIRTING} fill="#efe9df" />
        <rect y={l.floorY - SKIRTING} width={l.wallWidth} height={0.4} fill="#d4cabb" />
        <rect y={l.floorY} width={l.wallWidth} height={l.wallHeight - l.floorY} fill={`url(#${ids.floor})`} />
        <rect y={l.floorY} width={l.wallWidth} height={1.2} fill="#9c7f62" opacity={0.45} />
        {/* Oak boards, receding. */}
        {[0.3, 0.58, 0.82].map((f, i) => (
          <rect key={i} y={l.floorY + (l.wallHeight - l.floorY) * f} width={l.wallWidth} height={0.35} fill="#a88b6c" opacity={0.35} />
        ))}

        <image
          href={imageUrl}
          x={l.paintingX}
          y={l.paintingY}
          width={widthCm}
          height={heightCm}
          preserveAspectRatio="none"
          filter={`url(#${ids.art})`}
        />

        <Sofa x={l.sofaX} floor={l.floorY} ids={ids} />
        <SideTable x={l.tableX} floor={l.floorY} ids={ids} />
      </svg>
      <figcaption className="mt-3 text-center font-serif text-sm italic text-muted-foreground">
        A escala: obra de {statedW} × {statedH} cm sobre un sofá de 2 m
      </figcaption>
    </figure>
  );
};

export default RoomPreview;
