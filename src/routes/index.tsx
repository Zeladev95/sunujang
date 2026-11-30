import { createFileRoute, Link, Navigate } from "@tanstack/react-router";
import { useAuth } from "@/lib/auth";
import { GraduationCap, ClipboardList, Wallet, Banknote, Users, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Sunujang | Gestion des établissements scolaires" },
      {
        name: "description",
        content:
          "Sunujang centralise la gestion des élèves, des bulletins, des paiements et de la paie des enseignants.",
      },
      { property: "og:title", content: "Sunujang | Gestion scolaire" },
      {
        property: "og:description",
        content:
          "Gérez votre établissement scolaire avec Sunujang : élèves, notes, paiements et paie.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Landing,
});

function Landing() {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (user) return <Navigate to="/dashboard" />;

  return (
    <div className="min-h-screen bg-gradient-to-br from-background via-background to-accent/30">
      <header className="container mx-auto px-6 py-6 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="size-9 rounded-xl bg-primary text-primary-foreground grid place-items-center">
            <GraduationCap className="size-5" />
          </div>
          <span className="font-semibold text-lg">Sunujang</span>
        </div>
        <div className="flex gap-2">
          <Button asChild variant="ghost">
            <Link to="/login">Connexion</Link>
          </Button>
          <Button asChild>
            <Link to="/login" search={{ mode: "signup" } as any}>
              S'inscrire
            </Link>
          </Button>
        </div>
      </header>

      <section className="container mx-auto px-6 py-20 text-center max-w-3xl">
        <h1 className="text-4xl md:text-6xl font-bold tracking-tight">
          La gestion d'école,
          <br />
          <span className="text-primary">enfin simplifiée.</span>
        </h1>
        <p className="mt-6 text-lg text-muted-foreground">
          Élèves, classes, enseignants, notes, bulletins, paiements et salaires — tout ce dont votre
          établissement a besoin, dans une seule plateforme.
        </p>
        <div className="mt-8 flex gap-3 justify-center">
          <Button asChild size="lg">
            <Link to="/login">Démarrer</Link>
          </Button>
        </div>
      </section>

      <section className="container mx-auto px-6 pb-24 grid gap-4 md:grid-cols-3">
        {[
          { icon: Users, title: "Élèves & classes", desc: "Inscriptions, classes, niveaux." },
          {
            icon: ClipboardList,
            title: "Notes & bulletins",
            desc: "Saisie par enseignant, bulletins par trimestre.",
          },
          { icon: Wallet, title: "Paiements scolarité", desc: "Suivi des frais et des reçus." },
          { icon: Banknote, title: "Salaires des profs", desc: "Bulletins de salaire mensuels." },
          {
            icon: ShieldCheck,
            title: "Rôles & sécurité",
            desc: "Admin, enseignant, comptable, parent.",
          },
          { icon: GraduationCap, title: "Multi-utilisateurs", desc: "Une connexion par profil." },
        ].map((f) => (
          <div key={f.title} className="bg-card rounded-2xl p-6 border border-border shadow-sm">
            <f.icon className="size-6 text-primary" />
            <h3 className="mt-4 font-semibold">{f.title}</h3>
            <p className="text-sm text-muted-foreground mt-1">{f.desc}</p>
          </div>
        ))}
      </section>
    </div>
  );
}
