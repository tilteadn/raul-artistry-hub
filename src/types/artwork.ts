export type SaleType = 'none' | 'original' | 'print' | 'both';

export interface Artwork {
  id: string;
  title: string;
  subtitle?: string;
  collection: string;
  imageUrl: string | File;
  thumbnailUrl?: string;
  orientation?: 'portrait' | 'landscape' | 'square';
  year?: string;
  technique?: string;
  dimensions?: string;
  description?: string;
  featured?: boolean;
  createdAt: Date;
  // Store-related fields
  forSale?: boolean;
  saleType?: SaleType;
  originalPrice?: number;
  printPrice?: number;
  // A print (lámina) is sold separately from the original and has its own
  // size, which is not the painting's.
  printForSale?: boolean;
  printDimensions?: string;
  printDetails?: string;
  originalAvailable?: boolean;
  showInGallery?: boolean;
}

export interface Collection {
  id: string;
  name: string;
  description?: string;
  thumbnail?: string;
}
