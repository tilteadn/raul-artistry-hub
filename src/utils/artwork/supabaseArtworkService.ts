
// Only fixing the problematic part around line 263

import { supabase } from "@/integrations/supabase/client";
import { Artwork, Collection } from "@/types/artwork";
import { v4 as uuidv4 } from 'uuid';
import { ARTWORKS_ORDERED_VIEW, orderBySeries } from './ordering';

const STORAGE_BUCKET = 'artwork_images';

/**
 * Sanitizes a filename to make it storage-safe
 * @param filename Original filename
 * @returns Sanitized filename
 */
const sanitizeFilename = (filename: string): string => {
  // Replace accented characters with non-accented versions
  const withoutAccents = filename.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  
  // Replace spaces and special characters with dashes
  return withoutAccents
    .replace(/[^a-zA-Z0-9.]/g, '-')
    .replace(/-+/g, '-'); // Replace multiple consecutive dashes with a single dash
};

/**
 * Extracts the file path from a public URL
 * @param publicUrl The public URL of the file
 * @returns The file path in storage
 */
const extractFilePathFromUrl = (publicUrl: string): string | null => {
  try {
    // Extract the file path from the URL
    const url = new URL(publicUrl);
    const pathSegments = url.pathname.split('/');
    
    // Find the index of the bucket name in the path
    const bucketIndex = pathSegments.findIndex(segment => segment === STORAGE_BUCKET);
    
    if (bucketIndex === -1 || bucketIndex >= pathSegments.length - 1) {
      console.error('Could not find bucket in URL path:', publicUrl);
      return null;
    }
    
    // Join the remaining segments to form the file path
    return pathSegments.slice(bucketIndex + 1).join('/');
  } catch (error) {
    console.error('Error extracting file path from URL:', error);
    return null;
  }
};

// Uploaded object names embed a uuid, so a given path is immutable and can be
// cached indefinitely by browsers and the CDN.
const IMMUTABLE_CACHE_CONTROL = '31536000';

// Thumbnails live under this prefix so they are easy to identify and clean up.
const THUMBNAIL_PREFIX = 'thumbnails';

/**
 * Builds the storage path for an original's thumbnail.
 *
 * Thumbnails are always re-encoded as JPEG, so the extension is normalized to
 * match the actual bytes rather than inheriting the original's.
 *
 * Kept in sync with scripts/backfill-thumbnails.mjs.
 */
export const buildThumbnailPath = (uniqueName: string): string =>
  `${THUMBNAIL_PREFIX}/${uniqueName.replace(/\.[^.]+$/, '')}.jpg`;

/** Thumbnail paths written by regenerateThumbnail end in a short version id. */
const REGENERATED_THUMBNAIL = /-v[0-9a-f]{8}\.jpg$/;

export interface ThumbnailSource {
  id: string;
  title: string;
  imageUrl: string;
  thumbnailUrl: string | null;
  /** Already rebuilt with the current settings (size, colour). */
  upToDate: boolean;
}

/**
 * Every artwork (gallery and hidden ones) with its image and thumbnail, for
 * the "regenerate thumbnails" admin tool.
 */
export const getThumbnailSources = async (): Promise<ThumbnailSource[]> => {
  const { data, error } = await supabase
    .from('artworks')
    .select('id, title, image_url, thumbnail_url')
    .order('created_at', { ascending: true });
  if (error) throw error;
  return (data ?? []).map((row) => ({
    id: row.id,
    title: row.title,
    imageUrl: row.image_url,
    thumbnailUrl: row.thumbnail_url,
    upToDate: !!row.thumbnail_url && REGENERATED_THUMBNAIL.test(row.thumbnail_url),
  }));
};

/**
 * Rebuilds one artwork's thumbnail from its untouched original and points the
 * artwork at it.
 *
 * Thumbnails are cached for a year under their path, so the new one gets a
 * new path (a short version id) instead of overwriting the old object, which
 * browsers would keep showing. The old object is left in place.
 */
export const regenerateThumbnail = async (source: ThumbnailSource): Promise<string> => {
  const originalPath = extractFilePathFromUrl(source.imageUrl);
  if (!originalPath) throw new Error('La imagen original no está en el almacenamiento');

  const res = await fetch(source.imageUrl);
  if (!res.ok) throw new Error(`No se pudo descargar el original (${res.status})`);
  const original = await res.blob();

  const { generateThumbnailFile } = await import('./imageUtils');
  const thumbnail = await generateThumbnailFile(Object.assign(original, { name: originalPath }));

  const version = uuidv4().replace(/-/g, '').slice(0, 8);
  const path = `${THUMBNAIL_PREFIX}/${originalPath.replace(/\.[^.]+$/, '')}-v${version}.jpg`;
  const thumbnailUrl = await uploadToBucket(path, thumbnail);

  const { data, error } = await supabase
    .from('artworks')
    .update({ thumbnail_url: thumbnailUrl })
    .eq('id', source.id)
    .select('id');
  if (error) throw error;
  if (!data || data.length === 0) throw new Error('No se pudo guardar (¿sesión caducada?)');

  return thumbnailUrl;
};

/**
 * Normalizes the accepted upload inputs into a File
 */
const toFile = async (fileOrDataUrl: File | string): Promise<File> => {
  if (typeof fileOrDataUrl === 'string' && fileOrDataUrl.startsWith('data:')) {
    const res = await fetch(fileOrDataUrl);
    const blob = await res.blob();
    return new File([blob], `artwork-${uuidv4()}.jpg`, { type: 'image/jpeg' });
  }

  if (fileOrDataUrl instanceof File) {
    return fileOrDataUrl;
  }

  throw new Error('Invalid file format');
};

/**
 * Uploads a single file to the storage bucket and returns its public URL
 */
const uploadToBucket = async (filePath: string, file: File): Promise<string> => {
  console.log(`Uploading file to ${STORAGE_BUCKET}/${filePath}`);

  const { data, error } = await supabase.storage
    .from(STORAGE_BUCKET)
    .upload(filePath, file, {
      cacheControl: IMMUTABLE_CACHE_CONTROL,
      upsert: true
    });

  if (error) {
    console.error('Error uploading image:', error);
    throw error;
  }

  const { data: { publicUrl } } = supabase.storage
    .from(STORAGE_BUCKET)
    .getPublicUrl(data.path);

  return publicUrl;
};

/**
 * Uploads an image to Supabase storage along with a downscaled thumbnail.
 *
 * The gallery grid only ever renders the thumbnail; the full-resolution
 * original is reserved for the individual artwork page.
 *
 * @param fileOrDataUrl File or data URL to upload
 * @returns Public URLs of the original and its thumbnail
 */
export const uploadImage = async (
  fileOrDataUrl: File | string
): Promise<{ imageUrl: string; thumbnailUrl: string | null }> => {
  try {
    const file = await toFile(fileOrDataUrl);

    // Generate a unique file path with sanitized filename
    const sanitizedName = sanitizeFilename(file.name);
    const uniqueName = `${uuidv4()}-${sanitizedName}`;

    const imageUrl = await uploadToBucket(uniqueName, file);
    console.log('File uploaded successfully, public URL:', imageUrl);

    // A failed thumbnail must not cost the admin their upload — fall back to
    // having no thumbnail, which renders the original as before.
    let thumbnailUrl: string | null = null;
    try {
      const { generateThumbnailFile } = await import('./imageUtils');
      const thumbnailFile = await generateThumbnailFile(file);
      thumbnailUrl = await uploadToBucket(buildThumbnailPath(uniqueName), thumbnailFile);
      console.log('Thumbnail uploaded successfully, public URL:', thumbnailUrl);
    } catch (thumbnailError) {
      console.error('Error generating or uploading thumbnail:', thumbnailError);
    }

    return { imageUrl, thumbnailUrl };
  } catch (error) {
    console.error('Error in uploadImage:', error);
    throw error;
  }
};

/**
 * Maps database artwork to frontend Artwork type
 */
const mapDbArtworkToArtwork = (dbArtwork: any): Artwork => {
  // Artworks uploaded before thumbnail generation existed have no thumbnail.
  // Leave it undefined so the grid falls back to the original rather than
  // pointing at an object that isn't in the bucket.
  const thumbnailUrl = dbArtwork.thumbnail_url || undefined;

  return {
    id: dbArtwork.id,
    title: dbArtwork.title,
    subtitle: dbArtwork.subtitle,
    collection: dbArtwork.collection,
    imageUrl: dbArtwork.image_url,
    thumbnailUrl: thumbnailUrl,
    orientation: dbArtwork.orientation || undefined,
    year: dbArtwork.year || undefined,
    technique: dbArtwork.technique || undefined,
    dimensions: dbArtwork.dimensions || undefined,
    description: dbArtwork.description || undefined,
    featured: dbArtwork.featured || false,
    createdAt: new Date(dbArtwork.created_at),
  };
};

/**
 * Maps frontend Artwork to database format
 */
// Fix: Using a more specific type signature to avoid recursion issues
const mapArtworkToDbArtwork = (artwork: {
  title?: string;
  subtitle?: string;
  collection?: string;
  imageUrl?: string | File;
  thumbnailUrl?: string;
  orientation?: 'portrait' | 'landscape' | 'square';
  year?: string;
  technique?: string;
  dimensions?: string;
  description?: string;
  featured?: boolean;
}) => {
  // Thumbnails are real uploaded objects, produced by uploadImage. There is
  // nothing to derive here: if none was uploaded, the column stays null.
  const thumbnailUrl = artwork.thumbnailUrl;

  return {
    title: artwork.title || "",
    subtitle: artwork.subtitle,
    collection: artwork.collection || "",
    image_url: artwork.imageUrl,
    thumbnail_url: thumbnailUrl || null,
    orientation: artwork.orientation || null,
    year: artwork.year || null,
    technique: artwork.technique || null,
    dimensions: artwork.dimensions || null,
    description: artwork.description || null,
    featured: artwork.featured || false,
  };
};

/**
 * Retrieves all artworks from Supabase
 */
export const getAllArtworksFromDb = async (): Promise<Artwork[]> => {
  try {
    const { data, error } = await orderBySeries(
      supabase.from(ARTWORKS_ORDERED_VIEW).select('*').eq('show_in_gallery', true)
    );
    
    if (error) {
      console.error('Error fetching artworks:', error);
      throw error;
    }
    
    console.log(`Retrieved ${data?.length || 0} artworks from database`);
    return data ? data.map(mapDbArtworkToArtwork) : [];
  } catch (error) {
    console.error('Error in getAllArtworksFromDb:', error);
    throw error;
  }
};

/**
 * Retrieves paginated artworks from Supabase with optional filtering
 * @param page Page number (starting from 1)
 * @param pageSize Number of items per page
 * @param collection Optional collection filter
 */
export const getPaginatedArtworksFromDb = async (
  page: number = 1,
  pageSize: number = 9,
  collection?: string
): Promise<{ artworks: Artwork[]; total: number }> => {
  try {
    // Calculate range for pagination
    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;
    
    // Start query builder - only show gallery artworks
    let query = supabase.from(ARTWORKS_ORDERED_VIEW).select('*', { count: 'exact' }).eq('show_in_gallery', true);
    
    // Apply collection filter if provided
    if (collection) {
      query = query.eq('collection', collection);
    }
    
    // Apply range and order
    query = orderBySeries(query).range(from, to);
    
    // Execute query
    const { data, error, count } = await query;
    
    if (error) {
      console.error('Error fetching paginated artworks:', error);
      throw error;
    }
    
    console.log(`Retrieved ${data?.length || 0} paginated artworks from database (page ${page}, total: ${count || 0})`);
    
    return {
      artworks: data ? data.map(mapDbArtworkToArtwork) : [],
      total: count || 0
    };
  } catch (error) {
    console.error('Error in getPaginatedArtworksFromDb:', error);
    throw error;
  }
};

/**
 * Retrieves featured artworks from Supabase
 * Now selects artworks with featured=true flag
 */
export const getFeaturedArtworksFromDb = async (): Promise<Artwork[]> => {
  try {
    console.log('Fetching featured artworks from database...');
    
    const { data, error } = await supabase
      .from('artworks')
      .select('*')
      .eq('featured', true)
      .eq('show_in_gallery', true)
      .order('created_at', { ascending: false })
      .limit(3);
    
    if (error) {
      console.error('Error fetching featured artworks:', error);
      throw error;
    }
    
    console.log(`Retrieved ${data?.length || 0} featured artworks`);
    
    return data ? data.map(mapDbArtworkToArtwork) : [];
  } catch (error) {
    console.error('Error in getFeaturedArtworksFromDb:', error);
    throw error;
  }
};

/**
 * Retrieves a specific artwork by ID from Supabase
 */
export const getArtworkByIdFromDb = async (id: string): Promise<Artwork | null> => {
  try {
    const { data, error } = await supabase
      .from('artworks')
      .select('*')
      .eq('id', id)
      .single();
    
    if (error) {
      if (error.code === 'PGRST116') {
        // No rows returned (not found)
        return null;
      }
      console.error('Error fetching artwork by ID:', error);
      throw error;
    }
    
    return data ? mapDbArtworkToArtwork(data) : null;
  } catch (error) {
    console.error(`Error in getArtworkByIdFromDb for ID ${id}:`, error);
    throw error;
  }
};

/**
 * Retrieves artworks related to a given collection from Supabase
 */
export const getRelatedArtworksFromDb = async (collection: string, excludeId: string): Promise<Artwork[]> => {
  try {
    const { data, error } = await orderBySeries(
      supabase.from(ARTWORKS_ORDERED_VIEW).select('*').eq('collection', collection).neq('id', excludeId)
    ).limit(3);
    
    if (error) {
      console.error('Error fetching related artworks:', error);
      throw error;
    }
    
    return data ? data.map(mapDbArtworkToArtwork) : [];
  } catch (error) {
    console.error(`Error in getRelatedArtworksFromDb for collection ${collection}:`, error);
    throw error;
  }
};

/**
 * Retrieves all unique collections from Supabase
 */
export const getCollectionsFromDb = async (): Promise<Collection[]> => {
  try {
    // Get distinct collections
    const { data: collectionsData, error: collectionsError } = await supabase
      .from('artworks')
      .select('collection')
      .order('collection');
    
    if (collectionsError) {
      console.error('Error fetching collections:', collectionsError);
      throw collectionsError;
    }
    
    // Filter for unique collections
    const uniqueCollections = Array.from(
      new Set(collectionsData?.map(item => item.collection) || [])
    ).filter(Boolean);
    
    // For each collection, find an artwork to use as thumbnail
    const collections: Collection[] = [];
    
    for (const collection of uniqueCollections) {
      // Get first artwork in this collection to use as thumbnail
      const { data: artworkData } = await supabase
        .from('artworks')
        .select('image_url')
        .eq('collection', collection)
        .limit(1)
        .single();
      
      collections.push({
        id: collection.toLowerCase().replace(/\s+/g, "-"),
        name: collection,
        thumbnail: artworkData?.image_url || undefined,
      });
    }
    
    return collections;
  } catch (error) {
    console.error('Error in getCollectionsFromDb:', error);
    throw error;
  }
};

/**
 * Saves a new artwork to Supabase
 */
export const saveArtworkToDb = async (artwork: Artwork): Promise<Artwork> => {
  try {
    console.log('Saving new artwork to database:', artwork.title);
    
    // Handle image upload if it's a File object or data URL
    let imageUrl = artwork.imageUrl;
    let thumbnailUrl = artwork.thumbnailUrl;
    let orientation = artwork.orientation;

    if (typeof artwork.imageUrl === 'string' && artwork.imageUrl.startsWith('data:')) {
      console.log('Processing data URL image');
      const uploaded = await uploadImage(artwork.imageUrl);
      imageUrl = uploaded.imageUrl;
      thumbnailUrl = uploaded.thumbnailUrl || undefined;
      console.log('Uploaded data URL image:', imageUrl);

      // Detect orientation if not provided
      if (!orientation) {
        const { detectImageOrientation } = await import('./imageUtils');
        orientation = await detectImageOrientation(imageUrl as string);
        console.log('Detected image orientation:', orientation);
      }
    } else if (artwork.imageUrl instanceof File) {
      console.log('Processing File object');

      // Detect orientation if not provided
      if (!orientation) {
        const { detectImageOrientation } = await import('./imageUtils');
        orientation = await detectImageOrientation(artwork.imageUrl);
        console.log('Detected image orientation:', orientation);
      }

      const uploaded = await uploadImage(artwork.imageUrl);
      imageUrl = uploaded.imageUrl;
      thumbnailUrl = uploaded.thumbnailUrl || undefined;
      console.log('Uploaded File image:', imageUrl);
    } else if (typeof artwork.imageUrl === 'string' && artwork.imageUrl.startsWith('blob:')) {
      console.error('Blob URLs are not supported without the associated File object');
      throw new Error('Blob URLs are not supported for upload. Please provide the original file.');
    } else {
      console.log('Using existing image URL:', imageUrl);

      // Detect orientation if not provided and imageUrl is a string
      if (!orientation && typeof imageUrl === 'string') {
        const { detectImageOrientation } = await import('./imageUtils');
        orientation = await detectImageOrientation(imageUrl as string);
        console.log('Detected image orientation:', orientation);
      }
    }

    const dbArtwork = {
      ...mapArtworkToDbArtwork({
        ...artwork,
        imageUrl: typeof imageUrl === 'string' ? imageUrl : '',
        thumbnailUrl,
        orientation
      }),
      image_url: typeof imageUrl === 'string' ? imageUrl : '',
      orientation
    };
    
    console.log('Inserting artwork into database:', dbArtwork);
    const { data, error } = await supabase
      .from('artworks')
      .insert(dbArtwork)
      .select()
      .single();
    
    if (error) {
      console.error('Error saving artwork:', error);
      throw new Error(`Failed to save artwork: ${error.message}`);
    }
    
    if (!data) {
      throw new Error('No data returned after saving artwork');
    }
    
    console.log('Artwork saved successfully:', data.id);
    return mapDbArtworkToArtwork(data);
  } catch (error) {
    console.error('Error in saveArtworkToDb:', error);
    throw error;
  }
};

/**
 * Updates an existing artwork in Supabase
 */
export const updateArtworkInDb = async (id: string, artwork: Partial<Artwork>): Promise<Artwork> => {
  try {
    console.log(`Updating artwork ID: ${id}, Title: ${artwork.title}`);
    
    // Handle image upload if it's a File object or data URL
    let imageUrl = artwork.imageUrl;
    let thumbnailUrl = artwork.thumbnailUrl;
    let orientation = artwork.orientation;

    if (typeof artwork.imageUrl === 'string' && artwork.imageUrl.startsWith('data:')) {
      console.log('Processing data URL image for update');
      const uploaded = await uploadImage(artwork.imageUrl);
      imageUrl = uploaded.imageUrl;
      thumbnailUrl = uploaded.thumbnailUrl || undefined;
      console.log('Uploaded data URL image for update:', imageUrl);

      // Detect orientation if not provided
      if (!orientation) {
        const { detectImageOrientation } = await import('./imageUtils');
        orientation = await detectImageOrientation(imageUrl as string);
        console.log('Detected image orientation:', orientation);
      }
    } else if (artwork.imageUrl instanceof File) {
      console.log('Processing File object for update');

      // Detect orientation if not provided
      if (!orientation) {
        const { detectImageOrientation } = await import('./imageUtils');
        orientation = await detectImageOrientation(artwork.imageUrl);
        console.log('Detected image orientation:', orientation);
      }

      const uploaded = await uploadImage(artwork.imageUrl);
      imageUrl = uploaded.imageUrl;
      thumbnailUrl = uploaded.thumbnailUrl || undefined;
      console.log('Uploaded File image for update:', imageUrl);
    } else if (typeof artwork.imageUrl === 'string' && artwork.imageUrl.startsWith('blob:')) {
      console.error('Blob URLs are not supported without the associated File object');
      throw new Error('Blob URLs are not supported for upload. Please provide the original file.');
    } else {
      console.log('Using existing image URL for update:', imageUrl);
      
      // Detect orientation if not provided and imageUrl is a string
      if (!orientation && typeof imageUrl === 'string') {
        const { detectImageOrientation } = await import('./imageUtils');
        orientation = await detectImageOrientation(imageUrl as string);
        console.log('Detected image orientation:', orientation);
      }
    }
    
    // Create an object with only the fields we want to update
    const updateData: any = {
      ...mapArtworkToDbArtwork({
        ...artwork,
        imageUrl: typeof imageUrl === 'string' ? imageUrl : '',
        thumbnailUrl,
        orientation
      }),
      updated_at: new Date().toISOString()
    };
    
    // If we have a new image URL, update it
    if (typeof imageUrl === 'string') {
      updateData.image_url = imageUrl;
    }
    
    // If we have a new orientation, update it
    if (orientation) {
      updateData.orientation = orientation;
    }
    
    console.log('Updating artwork in database:', updateData);
    const { data, error } = await supabase
      .from('artworks')
      .update(updateData)
      .eq('id', id)
      .select()
      .single();
    
    if (error) {
      console.error('Error updating artwork:', error);
      throw new Error(`Failed to update artwork: ${error.message}`);
    }
    
    if (!data) {
      throw new Error('No data returned after updating artwork');
    }
    
    console.log('Artwork updated successfully:', data.id);
    return mapDbArtworkToArtwork(data);
  } catch (error) {
    console.error('Error in updateArtworkInDb:', error);
    throw error;
  }
};

/**
 * Deletes an artwork from Supabase
 */
export const deleteArtworkFromDb = async (id: string): Promise<void> => {
  try {
    console.log(`Deleting artwork ID: ${id}`);
    
    // First, get the artwork to retrieve its image URL
    const { data: artwork, error: fetchError } = await supabase
      .from('artworks')
      .select('image_url, thumbnail_url')
      .eq('id', id)
      .single();
    
    if (fetchError) {
      console.error('Error fetching artwork for deletion:', fetchError);
      throw new Error(`Failed to fetch artwork: ${fetchError.message}`);
    }
    
    // Delete the artwork record from the database
    const { error: deleteError } = await supabase
      .from('artworks')
      .delete()
      .eq('id', id);
    
    if (deleteError) {
      console.error('Error deleting artwork from database:', deleteError);
      throw new Error(`Failed to delete artwork: ${deleteError.message}`);
    }
    
    // If the artwork has images, delete them from storage. The thumbnail is a
    // separate object, so it has to be removed alongside the original.
    const urlsToDelete = [artwork?.image_url, artwork?.thumbnail_url].filter(Boolean) as string[];
    const filePaths: string[] = [];

    for (const url of urlsToDelete) {
      const filePath = extractFilePathFromUrl(url);
      if (filePath) {
        filePaths.push(filePath);
      } else {
        console.warn(`Could not extract file path from URL: ${url}`);
      }
    }

    if (filePaths.length > 0) {
      console.log(`Deleting files from storage: ${filePaths.join(', ')}`);
      const { error: storageError } = await supabase
        .storage
        .from(STORAGE_BUCKET)
        .remove(filePaths);

      if (storageError) {
        // Log the error but don't throw, as we've already deleted the artwork record
        console.error('Error deleting images from storage:', storageError);
        console.warn(`Files ${filePaths.join(', ')} may need manual deletion`);
      } else {
        console.log('Image files deleted successfully from storage');
      }
    } else {
      console.log('No images to delete from storage');
    }
    
    console.log('Artwork deleted successfully');
  } catch (error) {
    console.error('Error in deleteArtworkFromDb:', error);
    throw error;
  }
};
