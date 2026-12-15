
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { User, FileText, Award, GraduationCap, Image, MapPin, Book, Briefcase, Palette, Trophy, Globe } from "lucide-react";
import { cn } from "@/lib/utils";
import { artistInfo } from "@/utils/artist/artistData";
import { DEFAULT_ABOUT, getAboutContent } from "@/utils/artist/aboutService";
import { Skeleton } from "@/components/ui/skeleton";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import MetaTags from "@/components/MetaTags";

const AboutMe = () => {
  const [activeTab, setActiveTab] = useState<string>("bio");
  // Biography and CV are edited from /admin; if they cannot be loaded the
  // page falls back to the text built into the code.
  const { data: about, isLoading } = useQuery({
    queryKey: ["about-content"],
    queryFn: getAboutContent,
    // On failure show the built-in text soon instead of retrying for seconds.
    retry: 1,
    staleTime: 60_000,
  });
  const content = about ?? (isLoading ? null : DEFAULT_ABOUT);

  const getTypeIcon = (type: string) => {
    switch (type) {
      case "exhibition":
        return <Image className="h-5 w-5 text-primary" />;
      case "award":
        return <Award className="h-5 w-5 text-yellow-500" />;
      case "education":
        return <GraduationCap className="h-5 w-5 text-blue-500" />;
      default:
        return <FileText className="h-5 w-5 text-gray-500" />;
    }
  };

  const getSectionIcon = (section: string) => {
    switch (section) {
      case "ESTUDIOS":
      case "FORMACIÓN COMPLEMENTARIA":
        return <GraduationCap className="h-5 w-5" />;
      case "PREMIOS Y MENCIONES":
        return <Trophy className="h-5 w-5" />;
      case "EXPOSICIONES INDIVIDUALES":
      case "EXPOSICIONES COLECTIVAS":
        return <Palette className="h-5 w-5" />;
      case "ACTIVIDADES COMPLEMENTARIAS":
        return <Briefcase className="h-5 w-5" />;
      case "FERIAS DE ARTE":
        return <Globe className="h-5 w-5" />;
      case "OBRA EN GALERÍAS":
      case "OBRA EN COLECCIONES":
      case "OBRA EN PUBLICACIONES":
        return <Book className="h-5 w-5" />;
      case "DATOS PERSONALES":
        return <User className="h-5 w-5" />;
      default:
        return <FileText className="h-5 w-5" />;
    }
  };

  const fadeIn = {
    hidden: { opacity: 0 },
    visible: { opacity: 1, transition: { duration: 0.6 } }
  };

  return (
    <div className="min-h-screen">
      <MetaTags 
        title="Sobre Mí | Raúl Álvarez - Artista Plástico y Tatuador"
        description="Conoce a Raúl Álvarez, artista plástico y tatuador con estudio en A Coruña. Trayectoria artística, formación y estilo pictórico."
        keywords="Raúl Álvarez, biografía artista, trayectoria, arte gallego, pintor A Coruña, tatuador"
        canonicalUrl="https://raulalvarezpintura.es/sobre-mi"
        type="profile"
      />
      
      <div className="container mx-auto px-6 py-12">
        <motion.div 
          initial="hidden"
          animate="visible"
          variants={fadeIn}
          className="max-w-5xl mx-auto"
        >
          <header className="mb-12 text-center">
            <h1 className="text-4xl font-serif mb-4">Sobre mí</h1>
          </header>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 mb-16">
            <div className="lg:col-span-1">
              <div className="sticky top-24">
                <div className="aspect-square rounded-md overflow-hidden mb-6 shadow-md relative">
                  <img 
                    src={artistInfo.image} 
                    alt={artistInfo.name}
                    className="object-cover w-full h-full"
                    draggable="false"
                    onContextMenu={(e) => e.preventDefault()}
                    // Remove any error handling that might show toasts
                  />
                  <div className="absolute inset-0 bg-transparent pointer-events-none"></div>
                </div>
                <h2 className="text-2xl font-serif mb-2">{artistInfo.name}</h2>
                <p className="text-muted-foreground">{artistInfo.shortBio}</p>
              </div>
            </div>

            <div className="lg:col-span-2">
              <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
                <TabsList className="mb-6 grid w-full grid-cols-2">
                  <TabsTrigger value="bio" className="text-lg">
                    <User className="mr-2 h-4 w-4" />
                    Biografía
                  </TabsTrigger>
                  <TabsTrigger value="cv" className="text-lg">
                    <FileText className="mr-2 h-4 w-4" />
                    Curriculum
                  </TabsTrigger>
                </TabsList>

                <TabsContent value="bio" className="mt-0">
                  <Card>
                    <CardHeader>
                      <CardTitle>Biografía</CardTitle>
                      <CardDescription>Trayectoria artística y personal</CardDescription>
                    </CardHeader>
                    <CardContent>
                      {content ? (
                        <div className="prose max-w-none">
                          {content.biography.split(/\n\s*\n/).map((paragraph, index) => (
                            <p key={index} className="mb-4">{paragraph}</p>
                          ))}
                        </div>
                      ) : (
                        <LoadingText />
                      )}
                    </CardContent>
                  </Card>
                </TabsContent>

                <TabsContent value="cv" className="mt-0">
                  <Card>
                    <CardHeader>
                      <CardTitle>Curriculum Vitae</CardTitle>
                      <CardDescription>Formación, premios, exposiciones y trayectoria</CardDescription>
                    </CardHeader>
                    <CardContent className="p-0">
                      {!content && (
                        <div className="p-6">
                          <LoadingText />
                        </div>
                      )}
                      <div className="divide-y">
                        {(content?.sections ?? []).map((section, sectionIndex) => (
                          <div key={sectionIndex} className="py-6 px-6">
                            <div className="flex items-center gap-2 mb-4">
                              {getSectionIcon(section.title)}
                              <h3 className="text-lg font-medium">{section.title}</h3>
                            </div>
                            
                            <div className="ml-2 space-y-3">
                              {section.items.map((item, itemIndex) => (
                                <div key={itemIndex} className="flex gap-2">
                                  {item.year && (
                                    <span className="font-medium text-sm min-w-20">{item.year}</span>
                                  )}
                                  <p className="text-muted-foreground">{item.content}</p>
                                </div>
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    </CardContent>
                  </Card>
                </TabsContent>
              </Tabs>
            </div>
          </div>
        </motion.div>
      </div>
    </div>
  );
};

const LoadingText = () => (
  <div className="space-y-3" aria-label="Cargando">
    <Skeleton className="h-4 w-full" />
    <Skeleton className="h-4 w-11/12" />
    <Skeleton className="h-4 w-4/5" />
  </div>
);

export default AboutMe;

