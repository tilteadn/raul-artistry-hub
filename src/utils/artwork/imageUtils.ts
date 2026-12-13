
/**
 * Detects the orientation of an image
 * @param imageUrl URL of the image to analyze
 * @returns Promise resolving to 'portrait', 'landscape', or 'square'
 */
export const detectImageOrientation = async (
  imageUrl: string | File
): Promise<'portrait' | 'landscape' | 'square'> => {
  return new Promise((resolve, reject) => {
    const img = new Image();
    
    img.onload = () => {
      const { width, height } = img;
      const ratio = width / height;
      
      // Use a small threshold to account for negligible differences
      if (Math.abs(ratio - 1) < 0.05) {
        resolve('square');
      } else if (ratio > 1) {
        resolve('landscape');
      } else {
        resolve('portrait');
      }
    };
    
    img.onerror = () => {
      console.error('Error loading image for orientation detection');
      // Default to portrait if we can't load the image
      resolve('portrait');
    };
    
    // Handle both string URLs and File objects
    if (typeof imageUrl === 'string') {
      img.src = imageUrl;
    } else {
      img.src = URL.createObjectURL(imageUrl);
    }
  });
};

/** Longest side of a thumbnail, in pixels. */
export const THUMBNAIL_MAX_SIDE = 1000;
/** JPEG quality of thumbnails, 0-1. */
export const THUMBNAIL_QUALITY = 0.82;

/**
 * A 2D canvas in Display P3 where the browser supports it, so paintings
 * photographed on an iPhone (which are Display P3) keep their saturated reds
 * and oranges; the browser then embeds a Display P3 profile in the JPEG.
 * Falls back to sRGB elsewhere.
 */
const getWideGamutContext = (canvas: HTMLCanvasElement): CanvasRenderingContext2D | null => {
  try {
    const ctx = canvas.getContext('2d', { colorSpace: 'display-p3' } as CanvasRenderingContext2DSettings);
    if (ctx) return ctx;
  } catch {
    // Older browsers reject the option; use a plain context.
  }
  return canvas.getContext('2d');
};

/**
 * Generates a downscaled JPEG thumbnail from an image file.
 *
 * Grid cards are up to ~430 CSS px wide in a 4:5 frame, i.e. ~860 device
 * pixels on a retina screen, so the longest side is capped at 1000 px. The
 * full-resolution original is used on the artwork page and is never touched.
 *
 * @param file Original image file (or blob)
 * @param maxSide Maximum length of the longest side, in pixels
 * @param quality JPEG quality, 0-1
 * @returns A new File containing the thumbnail
 */
export const generateThumbnailFile = async (
  file: Blob & { name?: string },
  maxSide: number = THUMBNAIL_MAX_SIDE,
  quality: number = THUMBNAIL_QUALITY
): Promise<File> => {
  const objectUrl = URL.createObjectURL(file);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('Could not decode image for thumbnail generation'));
      image.src = objectUrl;
    });

    // Never upscale: a small original is already its own best thumbnail.
    const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
    const width = Math.round(img.width * scale);
    const height = Math.round(img.height * scale);

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;

    const ctx = getWideGamutContext(canvas);
    if (!ctx) {
      throw new Error('Could not get canvas context for thumbnail generation');
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, width, height);

    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob(resolve, 'image/jpeg', quality);
    });

    if (!blob) {
      throw new Error('Canvas produced no thumbnail blob');
    }

    // Always .jpg: canvas re-encodes to JPEG regardless of the source format.
    const baseName = (file.name ?? 'thumbnail').replace(/\.[^.]+$/, '');
    return new File([blob], `${baseName}.jpg`, { type: 'image/jpeg' });
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
};

/**
 * Gets the appropriate aspect ratio class based on orientation
 * @param orientation The orientation of the image
 * @returns Tailwind aspect ratio class
 */
export const getAspectRatioClass = (orientation?: 'portrait' | 'landscape' | 'square'): string => {
  switch (orientation) {
    case 'landscape':
      return 'aspect-[4/3]';
    case 'square':
      return 'aspect-square';
    case 'portrait':
    default:
      return 'aspect-[3/4]';
  }
};
