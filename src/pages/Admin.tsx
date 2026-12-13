
import { useEffect, useState } from "react";
import { LogOut, RefreshCw, ShoppingBag } from "lucide-react";
import { Link } from "react-router-dom";
import { v4 as uuidv4 } from 'uuid';
import MetaTags from "@/components/MetaTags";

import AdminPanel from "@/components/AdminPanel";
import AdminAuth from "@/components/AdminAuth";
import RegenerateThumbnailsButton from "@/components/admin/RegenerateThumbnailsButton";
import { useAdminAuth } from "@/hooks/use-admin-auth";
import { Artwork } from "@/types/artwork";
import { getAllArtworks, saveArtwork, updateArtwork, deleteArtwork, getPaginatedArtworks, getCollections } from "@/utils/artwork/artworkService";
import { Button } from "@/components/ui/button";
import { toast } from "@/hooks/use-toast";
import { describeSaveError } from "@/utils/artwork/errors";

const ITEMS_PER_PAGE = 9; // Number of artworks per page

const Admin = () => {
  const [artworks, setArtworks] = useState<Artwork[]>([]);
  const [collections, setCollections] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [isAdding, setIsAdding] = useState(false);
  const [isUpdating, setIsUpdating] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { isAuthenticated, isAdmin, isLoading, logout } = useAdminAuth();
  const [showAuthForm, setShowAuthForm] = useState(!isAuthenticated);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalArtworks, setTotalArtworks] = useState(0);
  const [collectionFilter, setCollectionFilter] = useState<string | undefined>(undefined);

  const loadArtworks = async () => {
    if (!isAdmin) return;
    
    setLoading(true);
    setError(null);
    try {
      console.log("Loading paginated artworks for admin...");
      const result = await getPaginatedArtworks(currentPage, ITEMS_PER_PAGE, collectionFilter);
      console.log(`Loaded ${result.artworks.length} artworks (page ${currentPage}/${result.totalPages}, total: ${result.total})`);
      setArtworks(result.artworks);
      setTotalPages(result.totalPages);
      setTotalArtworks(result.total);
    } catch (err) {
      console.error("Error loading artworks:", err);
      setError("Error al cargar las obras");
      toast({
        title: "Error",
        description: "Error al cargar las obras desde la base de datos",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const loadCollections = async () => {
    if (!isAdmin) return;
    
    try {
      const collectionsData = await getCollections();
      const collectionNames = collectionsData.map((c) => c.name);
      setCollections(collectionNames);
    } catch (err) {
      console.error("Error loading collections:", err);
    }
  };

  useEffect(() => {
    setShowAuthForm(!isAuthenticated);

    if (isAdmin) {
      loadCollections();
    }
  }, [isAuthenticated, isAdmin]);

  useEffect(() => {
    if (isAdmin) {
      loadArtworks();
    }
  }, [currentPage, collectionFilter, isAdmin]);

  // Collections are derived from the artworks themselves, so any write can
  // add or remove one: refresh both so the filter dropdown stays current.
  const refreshAfterWrite = async () => {
    await Promise.all([loadArtworks(), loadCollections()]);
  };

  // The Supabase session is the single source of truth; useAdminAuth picks the
  // new session up via onAuthStateChange, which flips isAuthenticated and
  // triggers the effects below. Nothing to store by hand here.
  const handleSuccessfulAuthentication = () => {
    setShowAuthForm(false);
  };

  const handleAddArtwork = async (artworkData: Omit<Artwork, "id" | "createdAt">) => {
    try {
      setIsAdding(true);
      console.log("Adding new artwork:", artworkData.title);
      
      const newArtwork: Artwork = {
        ...artworkData,
        id: uuidv4(),
        createdAt: new Date(),
      };
      
      const savedArtwork = await saveArtwork(newArtwork);
      console.log("Artwork saved successfully:", savedArtwork.id);
      
      await refreshAfterWrite();
      
      toast({
        title: "Éxito",
        description: "Obra añadida correctamente",
      });
      return savedArtwork;
    } catch (error) {
      console.error("Error adding artwork:", error);
      toast({
        title: "Error",
        description: `No se ha podido añadir la obra. ${describeSaveError(error)}`,
        variant: "destructive",
      });
      throw error;
    } finally {
      setIsAdding(false);
    }
  };

  const handleUpdateArtwork = async (
    id: string,
    artworkData: Omit<Artwork, "id" | "createdAt">
  ) => {
    try {
      setIsUpdating(true);
      console.log(`Updating artwork ID: ${id}, Title: ${artworkData.title}`);
      const existingArtwork = artworks.find((a) => a.id === id);
  
      if (!existingArtwork) {
        throw new Error("Artwork not found");
      }
      
      // Create complete artwork object with all required fields
      const updatedArtwork: Artwork = {
        ...artworkData,
        id: id,
        createdAt: existingArtwork.createdAt,
      };
  
      // Fix: Passing just the updatedArtwork object instead of id and updatedArtwork
      const result = await updateArtwork(updatedArtwork);
      console.log("Artwork updated successfully:", result.id);
  
      await refreshAfterWrite();
      
      toast({
        title: "Éxito",
        description: "Obra actualizada correctamente",
      });
      return result;
    } catch (error) {
      console.error("Error updating artwork:", error);
      toast({
        title: "Error",
        description: `No se ha podido actualizar la obra. ${describeSaveError(error)}`,
        variant: "destructive",
      });
      throw error;
    } finally {
      setIsUpdating(false);
    }
  };

  const handleDeleteArtwork = async (id: string) => {
    try {
      setIsDeleting(true);
      console.log(`Deleting artwork ID: ${id}`);
      await deleteArtwork(id);
      
      // Reload the current page to ensure pagination is up to date
      await refreshAfterWrite();
      
      toast({
        title: "Éxito",
        description: "Obra eliminada correctamente",
      });
    } catch (error) {
      console.error("Error deleting artwork:", error);
      toast({
        title: "Error",
        description: `No se ha podido eliminar la obra. ${describeSaveError(error)}`,
        variant: "destructive",
      });
      throw error;
    } finally {
      setIsDeleting(false);
    }
  };

  const handleToggleFeatured = async (id: string, featured: boolean) => {
    try {
      setIsUpdating(true);
      console.log(`Toggling featured status for artwork ID: ${id} to ${featured}`);
      
      const existingArtwork = artworks.find((a) => a.id === id);
      
      if (!existingArtwork) {
        throw new Error("Artwork not found");
      }
      
      const updatedArtwork: Artwork = {
        ...existingArtwork,
        featured: featured
      };
      
      // Fix: Passing just the updatedArtwork object instead of id and updatedArtwork
      const result = await updateArtwork(updatedArtwork);
      console.log("Artwork featured status updated successfully:", result.id, featured);
      
      await loadArtworks();
      
      toast({
        title: "Éxito",
        description: featured 
          ? "Obra añadida a destacados" 
          : "Obra eliminada de destacados",
      });
      
      return result;
    } catch (error) {
      console.error("Error updating artwork featured status:", error);
      toast({
        title: "Error",
        description: "Error al actualizar el estado destacado de la obra",
        variant: "destructive",
      });
      throw error;
    } finally {
      setIsUpdating(false);
    }
  };

  const handlePageChange = (page: number) => {
    setCurrentPage(page);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Fix: Matching the function signature to what AdminPanel expects
  const handleCollectionChange = (value: string | undefined) => {
    setCollectionFilter(value);
    setCurrentPage(1);
  };

  if (isLoading) {
    return (
      <div className="container mx-auto px-6 py-16">
        <div className="h-96 flex items-center justify-center">
          <div className="flex flex-col items-center gap-4">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
            <p className="text-muted-foreground">Verificando autenticación...</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen">
      <MetaTags 
        title="Administración | Raúl Álvarez"
        description="Panel de administración privado para gestionar el contenido del sitio web."
        canonicalUrl="https://raulalvarezpintura.es/admin"
      />
      
      <div className="bg-secondary py-16">
        <div className="container mx-auto px-6">
          <h1 className="font-serif text-4xl md:text-5xl font-medium text-primary text-center mb-4">
            Administración
          </h1>
          <p className="text-muted-foreground text-center max-w-2xl mx-auto">
            {isAuthenticated 
              ? "Gestiona las obras y colecciones de la galería." 
              : "Accede al panel de administración."}
          </p>
          
          {isAuthenticated && (
            <div className="flex flex-wrap justify-center gap-3 mt-6">
              {isAdmin && (
                <Button asChild>
                  <Link to="/admin/tienda">
                    <ShoppingBag className="mr-2 h-4 w-4" />
                    Configuración de la tienda
                  </Link>
                </Button>
              )}
              {isAdmin && <RegenerateThumbnailsButton onDone={loadArtworks} />}
              <Button variant="outline" onClick={logout}>
                <LogOut className="mr-2 h-4 w-4" />
                Cerrar sesión
              </Button>
            </div>
          )}
        </div>
      </div>
      
      <div className="container mx-auto px-6 py-16">
        {showAuthForm ? (
          <AdminAuth onAuthenticated={handleSuccessfulAuthentication} />
        ) : !isAdmin ? (
          <div
            role="alert"
            className="max-w-xl mx-auto flex flex-col items-center gap-4 p-10 bg-destructive/10 rounded-lg text-center"
          >
            <p className="font-medium text-destructive">
              Esta cuenta no tiene permisos de administración.
            </p>
            <p className="text-sm text-muted-foreground">
              Has iniciado sesión, pero la cuenta no está dada de alta como administradora, así que
              no podría guardar obras ni cambios. Cierra sesión y entra con la cuenta de
              administración, o pide que den de alta esta cuenta.
            </p>
            <Button variant="outline" onClick={logout}>
              <LogOut className="mr-2 h-4 w-4" />
              Cerrar sesión
            </Button>
          </div>
        ) : error ? (
          <div className="flex flex-col items-center justify-center p-12 bg-destructive/10 rounded-lg">
            <p className="text-center text-destructive mb-4">
              {error}
            </p>
            <Button 
              variant="outline" 
              onClick={loadArtworks}
              className="flex items-center"
            >
              <RefreshCw className="h-4 w-4 mr-2" />
              Reintentar
            </Button>
          </div>
        ) : (
          <AdminPanel
            artworks={artworks}
            collections={collections}
            onAddArtwork={handleAddArtwork}
            onUpdateArtwork={handleUpdateArtwork}
            onDeleteArtwork={handleDeleteArtwork}
            onToggleFeatured={handleToggleFeatured}
            isLoading={loading}
            isAdding={isAdding}
            isUpdating={isUpdating}
            isDeleting={isDeleting}
            currentPage={currentPage}
            totalPages={totalPages}
            totalArtworks={totalArtworks}
            onPageChange={handlePageChange}
            onCollectionChange={handleCollectionChange}
            collectionFilter={collectionFilter}
            onRefresh={refreshAfterWrite}
          />
        )}
      </div>
    </div>
  );
};

export default Admin;
