import { createFileRoute, Link } from "@tanstack/react-router";
import { ShieldAlert, ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_app/unauthorized")({
  component: UnauthorizedPage,
});

function UnauthorizedPage() {
  return (
    <div className="min-h-[60vh] flex flex-col items-center justify-center px-4 text-center">
      <div className="mb-6 rounded-full bg-destructive/10 p-6">
        <ShieldAlert className="size-12 text-destructive" />
      </div>
      <h1 className="text-3xl font-bold tracking-tight mb-2">Accès refusé</h1>
      <p className="text-muted-foreground max-w-md mb-8">
        Vous n'avez pas les permissions nécessaires pour accéder à cette page. Contactez un
        administrateur si vous pensez qu'il s'agit d'une erreur.
      </p>
      <div className="flex gap-3">
        <Button asChild variant="outline">
          <Link to="/dashboard">
            <ArrowLeft className="size-4 mr-2" />
            Retour au tableau de bord
          </Link>
        </Button>
      </div>
    </div>
  );
}
