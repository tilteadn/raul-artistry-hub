/**
 * Reads a painting's size from the free-text dimensions field: "50x50 cms",
 * "61X46 cm", "46x38  cms", "40,5 × 30 cm". Returns the two sides in
 * centimetres, larger first, or null when the text is not a size.
 *
 * Which side is the height is left open on purpose: the data mixes "21x29"
 * and "29x21" for the same format, so the room view takes the orientation
 * from the image itself and gives the longer side to the longer edge.
 */
export interface PaintingSize {
  longCm: number;
  shortCm: number;
}

const SIZE = /(\d+(?:[.,]\d+)?)\s*(?:cm|cms)?\s*[x×X*]\s*(\d+(?:[.,]\d+)?)\s*(cm|cms|mm|m)?\b/i;

export const parseDimensions = (text?: string | null): PaintingSize | null => {
  if (!text) return null;
  const match = SIZE.exec(text);
  if (!match) return null;

  const unit = (match[3] ?? "cm").toLowerCase();
  const factor = unit === "mm" ? 0.1 : unit === "m" ? 100 : 1;
  const a = parseFloat(match[1].replace(",", ".")) * factor;
  const b = parseFloat(match[2].replace(",", ".")) * factor;

  // Anything outside 5 cm – 5 m is a typo, not a painting.
  if (!(a >= 5 && b >= 5 && a <= 500 && b <= 500)) return null;
  return { longCm: Math.max(a, b), shortCm: Math.min(a, b) };
};

/**
 * Width and height in cm for an image of the given pixel size: the longer
 * side of the painting goes to the longer side of the image. The image's own
 * proportions are kept, so a photo that is not cropped exactly to the canvas
 * is never stretched.
 */
export const paintingSizeForImage = (
  size: PaintingSize,
  imageWidth: number,
  imageHeight: number,
): { widthCm: number; heightCm: number } => {
  const ratio = imageWidth > 0 && imageHeight > 0 ? imageWidth / imageHeight : size.longCm / size.shortCm;
  if (ratio >= 1) {
    return { widthCm: size.longCm, heightCm: size.longCm / ratio };
  }
  return { widthCm: size.longCm * ratio, heightCm: size.longCm };
};
