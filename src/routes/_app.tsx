import { createFileRoute, Navigate, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { AppLayout } from "@/components/AppLayout";
import { useAuth } from "@/lib/auth";
import { ConfirmProvider } from "@/lib/confirm";
import { supabase } from "@/integrations/supabase/client";
import { MfaChallenge } from "@/components/MfaChallenge";
import { Button } from "@/components/ui/button";
import { Lock } from "lucide-react";

export const Route = createFileRoute("/_app")({
  component: Guard,
});

function Guard() {
  const { user, loading, hasRole, rolesLoading, signOut } = useAuth();
  const nav = useNavigate();
  const [needsMfa, setNeedsMfa] = useState<boolean | null>(null);

  const { data: sub } = useQuery({
    queryKey: ["my-subscription", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data } = await supabase.rpc("my_subscription");
      return (data ?? [])[0] ?? null;
    },
  });

  const checkAal = useCallback(async () => {
    if (!user) return setNeedsMfa(false);
    const { data } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    setNeedsMfa(!!data && data.nextLevel === "aal2" && data.currentLevel !== data.nextLevel);
  }, [user]);

  useEffect(() => {
    void checkAal();
  }, [checkAal]);

  if (loading || (user && needsMfa === null)) {
    return (
      <div className="min-h-screen grid place-items-center text-muted-foreground">Chargement…</div>
    );
  }
  if (!user) return <Navigate to="/login" />;

  if (needsMfa) {
    return (
      <div className="min-h-screen grid place-items-center bg-background p-6">
        <div className="w-full max-w-md">
          <MfaChallenge
            email={user.email ?? ""}
            onVerified={() => setNeedsMfa(false)}
            onCancel={() => nav({ to: "/login" })}
            onRecover={() => nav({ to: "/mfa-recovery" })}
          />
        </div>
      </div>
    );
  }

  const trialExpired =
    sub?.status === "trial" && !!sub.trial_ends_at && new Date(sub.trial_ends_at) < new Date();
  const blocked =
    !rolesLoading &&
    !hasRole("superadmin") &&
    (sub?.status === "suspended" || sub?.status === "pending" || trialExpired);

  if (blocked) {
    return (
      <div className="min-h-screen grid place-items-center bg-background p-6">
        <div className="w-full max-w-md bg-card border border-border rounded-2xl p-8 text-center space-y-4">
          <div className="size-14 rounded-2xl bg-destructive/10 text-destructive grid place-items-center mx-auto">
            <Lock className="size-7" />
          </div>
          <h1 className="text-xl font-semibold">
            {sub?.status === "suspended"
              ? "Abonnement suspendu"
              : trialExpired
                ? "Période d'essai terminée"
                : "Établissement en attente de validation"}
          </h1>
          <p className="text-sm text-muted-foreground">
            {sub?.school_name ? `${sub.school_name} — ` : ""}
            l'accès à la plateforme est momentanément désactivé. Contactez l'administrateur de la
            plateforme pour réactiver votre abonnement.
          </p>
          <Button variant="outline" onClick={() => void signOut()}>
            Se déconnecter
          </Button>
        </div>
      </div>
    );
  }

  return (
    <ConfirmProvider>
      <AppLayout />
    </ConfirmProvider>
  );
}
