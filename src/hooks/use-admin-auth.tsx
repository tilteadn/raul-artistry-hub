
import { useState, useEffect } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";

/**
 * Admin authentication backed by real Supabase Auth.
 *
 * This previously called a `verify_admin_credentials` RPC and then set a
 * boolean in localStorage. That flag was purely cosmetic: no JWT was ever
 * issued, so every request — including admin uploads, updates and deletes —
 * still ran as `anon`, which is why the storage bucket and the artworks table
 * needed "anyone can write" policies. Signing in properly means the database
 * can distinguish the admin from an anonymous visitor, and those policies can
 * require an authenticated admin instead.
 *
 * Session persistence and token refresh are handled by supabase-js.
 */
export const useAdminAuth = () => {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let active = true;

    // Restore an existing session on mount.
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!active) return;
      setIsAuthenticated(!!session);
      setIsLoading(false);
    });

    // Keep local state in step with sign-in, sign-out and token refresh,
    // including changes made in another tab.
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      setIsAuthenticated(!!session);
      setIsLoading(false);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  const login = async (email: string, password: string): Promise<boolean> => {
    try {
      setIsLoading(true);

      const { data, error } = await supabase.auth.signInWithPassword({ email, password });

      if (error) {
        // Supabase returns a deliberately vague error for bad credentials;
        // don't leak whether the account exists.
        console.error("Authentication error:", error.message);
        toast.error("Credenciales incorrectas");
        return false;
      }

      return !!data.session;
    } catch (error) {
      console.error("Authentication error:", error);
      toast.error("Error al iniciar sesión");
      return false;
    } finally {
      setIsLoading(false);
    }
  };

  const logout = async () => {
    const { error } = await supabase.auth.signOut();

    if (error) {
      console.error("Sign out error:", error);
      toast.error("Error al cerrar sesión");
      return;
    }

    // onAuthStateChange clears isAuthenticated.
  };

  return {
    isAuthenticated,
    isLoading,
    login,
    logout
  };
};
