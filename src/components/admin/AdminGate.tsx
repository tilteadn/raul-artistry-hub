import { ReactNode } from "react";
import { LogOut } from "lucide-react";
import AdminAuth from "@/components/AdminAuth";
import { Button } from "@/components/ui/button";
import { useAdminAuth } from "@/hooks/use-admin-auth";

/**
 * Renders its children only for a signed-in admin. Otherwise shows, in order:
 * a spinner while the session is checked, the login form, or a no-permission
 * notice.
 */
const AdminGate = ({ children }: { children: ReactNode }) => {
  const { isAuthenticated, isAdmin, isLoading, logout } = useAdminAuth();

  if (isLoading) {
    return (
      <div className="h-96 flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
          <p className="text-muted-foreground">Verificando autenticación...</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) return <AdminAuth onAuthenticated={() => {}} />;

  if (!isAdmin) {
    return (
      <div
        role="alert"
        className="max-w-xl mx-auto flex flex-col items-center gap-4 p-10 bg-destructive/10 rounded-lg text-center"
      >
        <p className="font-medium text-destructive">Esta cuenta no tiene permisos de administración.</p>
        <p className="text-sm text-muted-foreground">
          Has iniciado sesión, pero la cuenta no está dada de alta como administradora, así que no
          podría guardar cambios. Cierra sesión y entra con la cuenta de administración.
        </p>
        <Button variant="outline" onClick={logout}>
          <LogOut className="mr-2 h-4 w-4" />
          Cerrar sesión
        </Button>
      </div>
    );
  }

  return <>{children}</>;
};

export default AdminGate;
