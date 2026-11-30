import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { GraduationCap } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/reset-password")({
  component: ResetPassword,
});

function ResetPassword() {
  const nav = useNavigate();
  const [ready, setReady] = useState(false);
  const [linkError, setLinkError] = useState<string | null>(null);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    // Detect error params returned by Supabase in the URL hash or query string
    const parseErrorFrom = (s: string) => {
      const p = new URLSearchParams(s.startsWith("#") ? s.slice(1) : s);
      const err = p.get("error") || p.get("error_code");
      const desc = p.get("error_description");
      if (!err && !desc) return null;
      const text = (desc || err || "").toLowerCase();
      if (text.includes("expired"))
        return "Le lien de réinitialisation a expiré. Veuillez en demander un nouveau.";
      if (text.includes("invalid") || text.includes("otp"))
        return "Le lien de réinitialisation est invalide. Veuillez en demander un nouveau.";
      return desc || "Le lien de réinitialisation est invalide ou a expiré.";
    };

    const hashErr = window.location.hash ? parseErrorFrom(window.location.hash) : null;
    const queryErr = window.location.search ? parseErrorFrom(window.location.search) : null;
    const initialErr = hashErr || queryErr;
    if (initialErr) {
      setLinkError(initialErr);
      return;
    }

    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY" || event === "SIGNED_IN") setReady(true);
    });
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) setReady(true);
    });

    // If neither a session nor a recovery event arrives shortly, treat link as invalid
    const timer = window.setTimeout(() => {
      setReady((r) => {
        if (!r) setLinkError("Le lien de réinitialisation est invalide ou a expiré.");
        return r;
      });
    }, 2500);

    return () => {
      sub.subscription.unsubscribe();
      window.clearTimeout(timer);
    };
  }, []);

  const checks = {
    length: password.length >= 8,
    upper: /[A-Z]/.test(password),
    lower: /[a-z]/.test(password),
    digit: /\d/.test(password),
    special: /[^A-Za-z0-9]/.test(password),
  };
  const isStrong = Object.values(checks).every(Boolean);
  const match = password === confirmPassword;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isStrong) {
      toast.error("Le mot de passe ne respecte pas les exigences de sécurité.");
      return;
    }
    if (!match) {
      toast.error("Les mots de passe ne correspondent pas.");
      return;
    }
    setBusy(true);
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      toast.success("Mot de passe mis à jour.");
      nav({ to: "/dashboard" });
    } catch (err: any) {
      toast.error(err.message ?? "Erreur");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen grid place-items-center p-6 bg-background">
      <div className="w-full max-w-md">
        <div className="mb-8 flex items-center gap-2">
          <div className="size-9 rounded-xl bg-primary text-primary-foreground grid place-items-center">
            <GraduationCap className="size-5" />
          </div>
          <span className="font-semibold text-lg">Sunujang</span>
        </div>
        <h1 className="text-2xl font-bold">Réinitialiser le mot de passe</h1>
        <p className="text-sm text-muted-foreground mt-1">
          {linkError
            ? "Impossible de réinitialiser votre mot de passe."
            : ready
              ? "Choisissez un nouveau mot de passe pour votre compte."
              : "Validation du lien en cours..."}
        </p>

        {linkError && (
          <div className="mt-6 rounded-lg border border-destructive/50 bg-destructive/10 p-4 text-sm text-destructive">
            <p className="font-medium">Lien invalide ou expiré</p>
            <p className="mt-1">{linkError}</p>
            <Button
              type="button"
              variant="outline"
              className="mt-4 w-full"
              onClick={() => nav({ to: "/login" })}
            >
              Demander un nouveau lien
            </Button>
          </div>
        )}

        {ready && !linkError && (
          <form onSubmit={submit} className="mt-8 space-y-4">
            <div>
              <Label htmlFor="password">Nouveau mot de passe</Label>
              <Input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={8}
              />
              <ul className="mt-2 space-y-1 text-xs">
                {[
                  { ok: checks.length, label: "Au moins 8 caractères" },
                  { ok: checks.upper, label: "Une lettre majuscule" },
                  { ok: checks.lower, label: "Une lettre minuscule" },
                  { ok: checks.digit, label: "Un chiffre" },
                  { ok: checks.special, label: "Un caractère spécial" },
                ].map((c) => (
                  <li key={c.label} className={c.ok ? "text-green-600" : "text-muted-foreground"}>
                    {c.ok ? "✓" : "•"} {c.label}
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <Label htmlFor="confirmPassword">Confirmer le mot de passe</Label>
              <Input
                id="confirmPassword"
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
                minLength={8}
              />
              {confirmPassword.length > 0 && !match && (
                <p className="mt-1 text-xs text-destructive">
                  Les mots de passe ne correspondent pas.
                </p>
              )}
            </div>
            <Button type="submit" className="w-full" disabled={busy || !isStrong || !match}>
              {busy ? "..." : "Mettre à jour"}
            </Button>
          </form>
        )}
      </div>
    </div>
  );
}
