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
export const STORE_ENABLED = false;
