import { supabase } from "@/integrations/supabase/client";
import { Artwork, SaleType } from "@/types/artwork";
import { ARTWORKS_ORDERED_VIEW, orderBySeries } from "@/utils/artwork/ordering";

/**
 * Maps database artwork to frontend Artwork type with store fields
 */
const mapDbArtworkToArtwork = (dbArtwork: any): Artwork => {
  return {
    id: dbArtwork.id,
    title: dbArtwork.title,
    subtitle: dbArtwork.subtitle,
    collection: dbArtwork.collection,
    imageUrl: dbArtwork.image_url,
    thumbnailUrl: dbArtwork.thumbnail_url,
    orientation: dbArtwork.orientation || undefined,
    year: dbArtwork.year || undefined,
    technique: dbArtwork.technique || undefined,
    dimensions: dbArtwork.dimensions || undefined,
    description: dbArtwork.description || undefined,
    featured: dbArtwork.featured || false,
    createdAt: new Date(dbArtwork.created_at),
    // Store fields
    forSale: dbArtwork.for_sale || false,
    saleType: (dbArtwork.sale_type as SaleType) || 'none',
    originalPrice: dbArtwork.original_price ? parseFloat(dbArtwork.original_price) : undefined,
    printPrice: dbArtwork.print_price ? parseFloat(dbArtwork.print_price) : undefined,
    printForSale: dbArtwork.print_for_sale || false,
    printDimensions: dbArtwork.print_dimensions || undefined,
    printDetails: dbArtwork.print_details || undefined,
    originalAvailable: dbArtwork.original_available ?? true,
    showInGallery: dbArtwork.show_in_gallery ?? true,
  };
};

/**
 * Artworks whose original is for sale (for_sale = true), in gallery order
 * (see ordering.ts). Toggled from /admin/tienda → Originales.
 */
export const getStoreArtworks = async (): Promise<Artwork[]> => {
  const { data, error } = await orderBySeries(
    supabase.from(ARTWORKS_ORDERED_VIEW).select('*').eq('for_sale', true)
  );

  if (error) {
    console.error('Error fetching store artworks:', error);
    throw error;
  }

  return (data ?? []).map(mapDbArtworkToArtwork);
};

/**
 * Artworks offered as a print (print_for_sale = true), in gallery order.
 * Toggled from /admin/tienda → Láminas.
 */
export const getStorePrints = async (): Promise<Artwork[]> => {
  const { data, error } = await orderBySeries(
    supabase.from(ARTWORKS_ORDERED_VIEW).select('*').eq('print_for_sale', true)
  );

  if (error) {
    console.error('Error fetching store prints:', error);
    throw error;
  }

  return (data ?? []).map(mapDbArtworkToArtwork);
};

/**
 * Every artwork with its sale fields, for the admin sale grid.
 */
export const getAllArtworksWithSaleInfo = async (): Promise<Artwork[]> => {
  const { data, error } = await orderBySeries(supabase.from(ARTWORKS_ORDERED_VIEW).select('*'));

  if (error) {
    console.error('Error fetching artworks for sale admin:', error);
    throw error;
  }

  return (data ?? []).map(mapDbArtworkToArtwork);
};

/**
 * Update only the sale fields of one artwork. Writes are restricted to
 * admins by RLS.
 */
export interface SaleChanges {
  forSale?: boolean;
  originalPrice?: number | null;
  printForSale?: boolean;
  printPrice?: number | null;
  printDimensions?: string | null;
  printDetails?: string | null;
}

export const updateArtworkSale = async (id: string, changes: SaleChanges): Promise<void> => {
  const update: {
    for_sale?: boolean;
    original_price?: number | null;
    print_for_sale?: boolean;
    print_price?: number | null;
    print_dimensions?: string | null;
    print_details?: string | null;
  } = {};
  if (changes.forSale !== undefined) update.for_sale = changes.forSale;
  if (changes.originalPrice !== undefined) update.original_price = changes.originalPrice;
  if (changes.printForSale !== undefined) update.print_for_sale = changes.printForSale;
  if (changes.printPrice !== undefined) update.print_price = changes.printPrice;
  if (changes.printDimensions !== undefined) update.print_dimensions = changes.printDimensions;
  if (changes.printDetails !== undefined) update.print_details = changes.printDetails;

  const { data, error } = await supabase
    .from('artworks')
    .update(update)
    .eq('id', id)
    .select('id');

  if (error) {
    console.error('Error updating sale fields:', error);
    throw error;
  }
  // RLS silently filters the row out instead of erroring when the session
  // is not an admin; treat that as a failure so the UI can roll back.
  if (!data || data.length === 0) {
    throw new Error('No se ha podido guardar el cambio (¿sesión caducada?)');
  }
};

/**
 * Get a single artwork with store details
 */
export const getStoreArtworkById = async (id: string): Promise<Artwork | null> => {
  try {
    const { data, error } = await supabase
      .from('artworks')
      .select('*')
      .eq('id', id)
      .maybeSingle();

    if (error) {
      console.error('Error fetching store artwork:', error);
      throw error;
    }

    return data ? mapDbArtworkToArtwork(data) : null;
  } catch (error) {
    console.error('Error in getStoreArtworkById:', error);
    throw error;
  }
};

/**
 * Generate WhatsApp link with pre-filled message
 */
export const generateWhatsAppLink = (
  artwork: Artwork,
  type: 'original' | 'print',
  phoneNumber: string = '34620365249'
): string => {
  const price = type === 'original' ? artwork.originalPrice : artwork.printPrice;
  const priceText = price ? ` (${price}€)` : '';
  const typeText =
    type === 'original'
      ? 'el original'
      : `una lámina${artwork.printDimensions ? ` de ${artwork.printDimensions}` : ''}`;
  const baseUrl = 'https://raulalvarezpintura.es';
  const artworkUrl = `${baseUrl}/tienda/${artwork.id}?type=${type}`;
  
  const message = encodeURIComponent(
    `¡Hola! Me interesa ${typeText} de la obra "${artwork.title}"${priceText}. Aquí está el enlace: ${artworkUrl}\n¿Podrías darme más información?`
  );
  
  return `https://wa.me/${phoneNumber}?text=${message}`;
};
