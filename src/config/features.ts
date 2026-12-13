/**
 * Feature flags.
 *
 * Flip a value here to bring a section back; nothing else needs editing.
 */

/**
 * Controls the "Tienda" section: its navigation entry and its routes.
 *
 * While disabled, /tienda and /tienda/:id redirect to the home page rather
 * than 404, so any store links already shared with customers still land
 * somewhere sensible. The underlying pages and data are left untouched.
 */
export const STORE_ENABLED = true;

/**
 * Controls the "En una pared" view on artwork pages: the painting drawn to
 * scale on a wall above a 2 m sofa, so visitors can judge its real size.
 *
 * It only appears for artworks whose dimensions can be read ("50x50 cms",
 * "61X46 cm"…). Set to false to hide it everywhere.
 */
export const ROOM_VIEW_ENABLED = true;
