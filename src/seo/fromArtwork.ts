import type { Artwork } from "@/types/artwork";
import type { SeoArtwork } from "./artworkSeo";

/** The app's Artwork in the shape the SEO helpers take. */
export const toSeoArtwork = (a: Artwork): SeoArtwork => ({
  id: a.id,
  title: a.title,
  subtitle: a.subtitle,
  description: a.description,
  technique: a.technique,
  year: a.year,
  dimensions: a.dimensions,
  imageUrl: typeof a.imageUrl === "string" ? a.imageUrl : "",
  createdAt: a.createdAt ? new Date(a.createdAt).toISOString() : null,
  forSale: a.forSale,
  originalPrice: a.originalPrice,
  originalAvailable: a.originalAvailable,
  printForSale: a.printForSale,
  printPrice: a.printPrice,
});
