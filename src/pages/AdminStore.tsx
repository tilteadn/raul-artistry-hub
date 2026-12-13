import { Link } from "react-router-dom";
import { ArrowLeft, ExternalLink, LogOut } from "lucide-react";
import MetaTags from "@/components/MetaTags";
import AdminGate from "@/components/admin/AdminGate";
import SaleGridTab from "@/components/admin/SaleGridTab";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAdminAuth } from "@/hooks/use-admin-auth";

/**
 * Store settings, separate from the gallery admin: which originals are on
 * sale and at what price, and which artworks are sold as prints (láminas),
 * with the print's own price and size.
 */
const AdminStore = () => {
  const { isAuthenticated, isAdmin, logout } = useAdminAuth();
  const showActions = isAuthenticated && isAdmin;

  return (
    <div className="min-h-screen">
      <MetaTags
        title="Configuración de la tienda | Raúl Álvarez"
        description="Panel privado para gestionar las obras a la venta."
        canonicalUrl="https://raulalvarezpintura.es/admin/tienda"
      />

      <div className="bg-secondary py-10 md:py-14">
        <div className="container mx-auto px-4 md:px-6">
          <Link
            to="/admin"
            className="inline-flex items-center text-sm text-muted-foreground hover:text-foreground mb-4"
          >
            <ArrowLeft className="mr-1 h-4 w-4" />
            Volver a la administración
          </Link>
          <h1 className="font-serif text-3xl md:text-5xl font-medium text-primary mb-3">
            Configuración de la tienda
          </h1>
          <p className="text-muted-foreground max-w-2xl">
            Elige qué originales y qué láminas están a la venta, y a qué precio. Los cambios se ven en la tienda al momento.
          </p>
          {showActions && (
            <div className="flex flex-wrap gap-3 mt-6">
              <Button asChild variant="outline">
                <a href="/tienda" target="_blank" rel="noopener noreferrer">
                  <ExternalLink className="mr-2 h-4 w-4" />
                  Ver la tienda
                </a>
              </Button>
              <Button variant="outline" onClick={logout}>
                <LogOut className="mr-2 h-4 w-4" />
                Cerrar sesión
              </Button>
            </div>
          )}
        </div>
      </div>

      <div className="container mx-auto px-4 md:px-6 py-8 md:py-12">
        <AdminGate>
          <Tabs defaultValue="originales" className="space-y-6">
            <TabsList className="h-12 w-full sm:w-auto">
              <TabsTrigger value="originales" className="h-10 flex-1 sm:flex-none px-6 text-base">
                Originales
              </TabsTrigger>
              <TabsTrigger value="laminas" className="h-10 flex-1 sm:flex-none px-6 text-base">
                Láminas
              </TabsTrigger>
            </TabsList>
            <TabsContent value="originales">
              <SaleGridTab kind="original" />
            </TabsContent>
            <TabsContent value="laminas">
              <SaleGridTab kind="print" />
            </TabsContent>
          </Tabs>
        </AdminGate>
      </div>
    </div>
  );
};

export default AdminStore;
