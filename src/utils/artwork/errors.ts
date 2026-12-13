/**
 * Turns a Supabase error (PostgREST or Storage) into a message the admin can
 * act on.
 *
 * Writes are gated by RLS on public.is_admin(). A signed-in account that is
 * not listed in public.admin_users gets rejected: PostgREST answers 42501,
 * Storage answers 400/403 with "new row violates row-level security policy".
 * Those must never be swallowed, or the panel looks like it saved.
 */
export const isPermissionError = (error: unknown): boolean => {
  if (!error || typeof error !== "object") return false;
  const e = error as { code?: string; statusCode?: string | number; status?: number; message?: string };
  if (e.code === "42501") return true;
  if (String(e.statusCode) === "403" || e.status === 403) return true;
  return /row-level security|permission denied|unauthorized/i.test(e.message ?? "");
};

export const PERMISSION_ERROR_MESSAGE =
  "Esta cuenta no tiene permisos de administración, así que no se ha guardado nada.";

export const describeSaveError = (error: unknown): string => {
  if (isPermissionError(error)) return PERMISSION_ERROR_MESSAGE;
  if (error instanceof Error && error.message) return error.message;
  if (error && typeof error === "object" && "message" in error) {
    return String((error as { message: unknown }).message);
  }
  return "Error desconocido";
};
