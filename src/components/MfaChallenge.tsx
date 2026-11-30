import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ShieldCheck, Loader2, KeyRound } from "lucide-react";
import { toast } from "sonner";
import { consumeRecoveryCode } from "@/lib/mfa.functions";

type Props = {
  email: string;
  onVerified: () => void;
  onCancel: () => void;
  onRecover: () => void;
};

/** Écran de challenge 2FA dédié, affiché après la validation du mot de passe. */
export function MfaChallenge({ email, onVerified, onCancel, onRecover }: Props) {
  const [code, setCode] = useState("");
  const [mode, setMode] = useState<"totp" | "recovery">("totp");
  const [recoveryCode, setRecoveryCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [factorId, setFactorId] = useState<string | null>(null);
  const [loadingFactor, setLoadingFactor] = useState(true);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    supabase.auth.mfa.listFactors().then(({ data, error }) => {
      setLoadingFactor(false);
      if (error) return toast.error(error.message);
      const totp = (data?.totp ?? []).find((f) => f.status === "verified") ?? data?.totp?.[0];
      if (!totp) {
        toast.error("Aucun facteur 2FA vérifié sur ce compte.");
        return;
      }
      setFactorId(totp.id);
      inputRef.current?.focus();
    });
  }, []);

  const verify = async (value: string) => {
    if (!factorId || value.length !== 6) return;
    setBusy(true);
    try {
      const ch = await supabase.auth.mfa.challenge({ factorId });
      if (ch.error) throw ch.error;
      const v = await supabase.auth.mfa.verify({
        factorId,
        challengeId: ch.data.id,
        code: value,
      });
      if (v.error) throw new Error("Code invalide ou expiré.");
      toast.success("Vérification réussie");
      onVerified();
    } catch (err) {
      setCode("");
      toast.error(err instanceof Error ? err.message : "Vérification impossible");
      inputRef.current?.focus();
    } finally {
      setBusy(false);
    }
  };

  const submitRecoveryCode = async () => {
    const value = recoveryCode.trim();
    if (value.length < 6) return;
    setBusy(true);
    try {
      await consumeRecoveryCode({ data: { code: value } });
      await supabase.auth.refreshSession();
      toast.success("Code de récupération accepté — reconfigurez votre 2FA.");
      onVerified();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Code de récupération invalide");
    } finally {
      setBusy(false);
    }
  };

  const cancel = async () => {
    await supabase.auth.signOut();
    onCancel();
  };

  return (
    <div className="space-y-6">
      <div className="text-center space-y-2">
        <div className="mx-auto size-14 rounded-full bg-primary/10 text-primary grid place-items-center">
          {mode === "totp" ? <ShieldCheck className="size-7" /> : <KeyRound className="size-7" />}
        </div>
        <h1 className="text-2xl font-bold">Vérification en deux étapes</h1>
        <p className="text-sm text-muted-foreground">
          {mode === "totp" ? (
            <>
              Saisissez le code à 6 chiffres généré par votre application d&apos;authentification
              pour <strong>{email}</strong>.
            </>
          ) : (
            <>
              Saisissez l&apos;un des codes de récupération sauvegardés lors de l&apos;activation de
              la 2FA pour <strong>{email}</strong>.
            </>
          )}
        </p>
      </div>

      {mode === "totp" ? (
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            verify(code);
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor="mfa-code">Code de vérification</Label>
            <Input
              id="mfa-code"
              ref={inputRef}
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              placeholder="000000"
              value={code}
              disabled={busy || loadingFactor || !factorId}
              className="text-center text-xl font-mono tracking-[0.5em] h-12"
              onChange={(e) => {
                const v = e.target.value.replace(/\D/g, "").slice(0, 6);
                setCode(v);
                if (v.length === 6) verify(v);
              }}
            />
          </div>
          <Button
            type="submit"
            className="w-full"
            disabled={busy || code.length !== 6 || !factorId}
          >
            {busy && <Loader2 className="size-4 mr-2 animate-spin" />}
            {busy ? "Vérification…" : "Vérifier et se connecter"}
          </Button>
        </form>
      ) : (
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            submitRecoveryCode();
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor="recovery-code">Code de récupération</Label>
            <Input
              id="recovery-code"
              autoComplete="one-time-code"
              placeholder="XXXXX-XXXXX"
              value={recoveryCode}
              disabled={busy}
              className="text-center text-lg font-mono tracking-widest h-12 uppercase"
              onChange={(e) => setRecoveryCode(e.target.value.toUpperCase().slice(0, 11))}
            />
            <p className="text-xs text-muted-foreground">
              Chaque code ne fonctionne qu&apos;une seule fois. Après connexion, réactivez la 2FA
              depuis la page Sécurité.
            </p>
          </div>
          <Button type="submit" className="w-full" disabled={busy || recoveryCode.length < 6}>
            {busy && <Loader2 className="size-4 mr-2 animate-spin" />}
            {busy ? "Vérification…" : "Se connecter avec ce code"}
          </Button>
        </form>
      )}

      <div className="space-y-2 text-center text-xs text-muted-foreground">
        {mode === "totp" ? (
          <button
            type="button"
            onClick={() => setMode("recovery")}
            className="hover:text-foreground underline"
          >
            Utiliser un code de récupération
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setMode("totp")}
            className="hover:text-foreground underline"
          >
            ← Utiliser mon application d&apos;authentification
          </button>
        )}
        <div>
          <button type="button" onClick={onRecover} className="hover:text-foreground underline">
            Je n&apos;ai plus ni application ni code de récupération
          </button>
        </div>
        <div>
          <button type="button" onClick={cancel} className="hover:text-foreground">
            ← Utiliser un autre compte
          </button>
        </div>
      </div>
    </div>
  );
}
