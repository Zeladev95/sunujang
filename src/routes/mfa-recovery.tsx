import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ShieldAlert, MailCheck, KeyRound, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/mfa-recovery")({
  component: MfaRecoveryPage,
});

type Step = "request" | "verify" | "reset" | "done";

function MfaRecoveryPage() {
  const nav = useNavigate();
  const [step, setStep] = useState<Step>("request");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [removedCount, setRemovedCount] = useState(0);

  const sendCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const { error } = await supabase.auth.signInWithOtp({
        email,
        options: { shouldCreateUser: false },
      });
      if (error) throw error;
      toast.success("Code envoyé à votre adresse e-mail.");
      setStep("verify");
    } catch (err: any) {
      toast.error(err.message ?? "Impossible d'envoyer le code.");
    } finally {
      setBusy(false);
    }
  };

  const verifyCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (code.length !== 6) return toast.error("Saisissez le code à 6 chiffres.");
    setBusy(true);
    try {
      const { error } = await supabase.auth.verifyOtp({
        email,
        token: code,
        type: "email",
      });
      if (error) throw error;
      setStep("reset");
    } catch (err: any) {
      toast.error(err.message ?? "Code invalide ou expiré.");
    } finally {
      setBusy(false);
    }
  };

  const resetFactors = async () => {
    setBusy(true);
    try {
      const { data, error } = await supabase.auth.mfa.listFactors();
      if (error) throw error;
      const factors = [...(data.totp || []), ...((data as any).phone || [])];
      let removed = 0;
      for (const f of factors) {
        const { error: unErr } = await supabase.auth.mfa.unenroll({ factorId: f.id });
        if (!unErr) removed += 1;
      }
      setRemovedCount(removed);
      setStep("done");
      toast.success("Facteurs 2FA supprimés. Configurez-en un nouveau.");
    } catch (err: any) {
      toast.error(err.message ?? "Erreur lors de la suppression des facteurs.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen grid place-items-center bg-background p-6">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center space-y-2">
          <div className="mx-auto size-14 rounded-full bg-amber-100 dark:bg-amber-950/40 text-amber-600 grid place-items-center">
            <ShieldAlert className="size-7" />
          </div>
          <h1 className="text-2xl font-bold">Récupération 2FA</h1>
          <p className="text-sm text-muted-foreground">
            Vous avez perdu l'accès à votre application d'authentification ? Récupérez l'accès via
            votre e-mail puis réenrôlez un nouveau facteur TOTP.
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-card p-6 shadow-sm space-y-4">
          <Stepper step={step} />

          {step === "request" && (
            <form onSubmit={sendCode} className="space-y-4">
              <div>
                <Label htmlFor="email">Adresse e-mail du compte</Label>
                <Input
                  id="email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  autoFocus
                />
                <p className="text-xs text-muted-foreground mt-1">
                  Nous enverrons un code à 6 chiffres pour vérifier votre identité.
                </p>
              </div>
              <Button type="submit" className="w-full" disabled={busy}>
                <MailCheck className="size-4 mr-2" />
                {busy ? "Envoi…" : "Envoyer le code de vérification"}
              </Button>
            </form>
          )}

          {step === "verify" && (
            <form onSubmit={verifyCode} className="space-y-4">
              <div className="rounded-lg bg-muted/50 border border-border/60 p-3 text-sm">
                Un code a été envoyé à <strong>{email}</strong>. Vérifiez également vos spams.
              </div>
              <div>
                <Label htmlFor="code">Code à 6 chiffres</Label>
                <Input
                  id="code"
                  inputMode="numeric"
                  maxLength={6}
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                  required
                  autoFocus
                  className="tracking-[0.4em] text-center text-lg font-mono"
                />
              </div>
              <Button type="submit" className="w-full" disabled={busy || code.length !== 6}>
                <KeyRound className="size-4 mr-2" />
                {busy ? "Vérification…" : "Vérifier le code"}
              </Button>
              <button
                type="button"
                onClick={() => setStep("request")}
                className="w-full text-xs text-muted-foreground hover:text-foreground"
              >
                Renvoyer un code à une autre adresse
              </button>
            </form>
          )}

          {step === "reset" && (
            <div className="space-y-4">
              <div className="rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 p-3 text-sm flex gap-2">
                <ShieldAlert className="size-4 text-amber-600 shrink-0 mt-0.5" />
                <span>
                  Identité confirmée. La prochaine étape supprime définitivement vos facteurs 2FA
                  actuels. Vous devrez en configurer un nouveau immédiatement après.
                </span>
              </div>
              <Button
                onClick={resetFactors}
                disabled={busy}
                variant="destructive"
                className="w-full"
              >
                {busy ? "Suppression…" : "Supprimer mes facteurs 2FA"}
              </Button>
            </div>
          )}

          {step === "done" && (
            <div className="space-y-4 text-center">
              <div className="mx-auto size-12 rounded-full bg-green-100 dark:bg-green-950/40 text-green-600 grid place-items-center">
                <CheckCircle2 className="size-6" />
              </div>
              <p className="text-sm">
                {removedCount > 0
                  ? `${removedCount} facteur(s) supprimé(s).`
                  : "Aucun facteur actif n'a été trouvé."}{" "}
                Rendez-vous sur la page Sécurité pour configurer un nouveau TOTP.
              </p>
              <Button className="w-full" onClick={() => nav({ to: "/security" })}>
                Configurer un nouveau facteur 2FA
              </Button>
            </div>
          )}
        </div>

        <p className="text-center text-xs text-muted-foreground">
          <Link to="/login" className="hover:underline">
            ← Retour à la connexion
          </Link>
        </p>
      </div>
    </div>
  );
}

function Stepper({ step }: { step: Step }) {
  const steps: { key: Step; label: string }[] = [
    { key: "request", label: "E-mail" },
    { key: "verify", label: "Code" },
    { key: "reset", label: "Réinit." },
    { key: "done", label: "Terminé" },
  ];
  const idx = steps.findIndex((s) => s.key === step);
  return (
    <div className="flex items-center gap-2">
      {steps.map((s, i) => (
        <div key={s.key} className="flex items-center gap-2 flex-1">
          <div
            className={`size-7 shrink-0 rounded-full grid place-items-center text-xs font-medium ${
              i <= idx ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"
            }`}
          >
            {i + 1}
          </div>
          <span
            className={`text-xs ${i === idx ? "font-semibold text-foreground" : "text-muted-foreground"}`}
          >
            {s.label}
          </span>
          {i < steps.length - 1 && (
            <div className={`h-px flex-1 ${i < idx ? "bg-primary" : "bg-border"}`} />
          )}
        </div>
      ))}
    </div>
  );
}
