import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/FormDialog";
import { useAuth } from "@/lib/auth";
import {
  removeMfaFactor as removeMfaFactorFn,
  generateRecoveryCodes,
  recoveryCodesStatus,
} from "@/lib/mfa.functions";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  ShieldCheck,
  ShieldAlert,
  LogOut,
  Smartphone,
  Trash2,
  KeyRound,
  Copy,
  Download,
} from "lucide-react";

export const Route = createFileRoute("/_app/security")({
  component: SecurityPage,
});

type Factor = { id: string; friendly_name?: string | null; factor_type: string; status: string };

type ConfirmDialog = {
  open: boolean;
  title: string;
  description: string;
  variant?: "default" | "destructive";
  require2fa?: boolean;
  onConfirm: () => void;
};

function SecurityPage() {
  const { user, hasRole } = useAuth();
  const [factors, setFactors] = useState<Factor[]>([]);
  const [enrollState, setEnrollState] = useState<{
    factorId: string;
    qr: string;
    secret: string;
  } | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [session, setSession] = useState<{
    created_at?: string;
    aal?: string;
    expires_at?: number;
  } | null>(null);
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialog>({
    open: false,
    title: "",
    description: "",
    onConfirm: () => {},
  });
  const [recoveryRemaining, setRecoveryRemaining] = useState<number | null>(null);
  const [newCodes, setNewCodes] = useState<string[] | null>(null);
  const [codesBusy, setCodesBusy] = useState(false);
  const [twoFaCode, setTwoFaCode] = useState("");
  const [twoFaBusy, setTwoFaBusy] = useState(false);

  const loadFactors = async () => {
    const { data, error } = await supabase.auth.mfa.listFactors();
    if (error) return toast.error(error.message);
    setFactors([...(data.totp || []), ...((data as any).phone || [])] as Factor[]);
  };

  const loadRecoveryStatus = async () => {
    try {
      const res = await recoveryCodesStatus({});
      setRecoveryRemaining(res.remaining);
    } catch {
      setRecoveryRemaining(null);
    }
  };

  const regenerateCodes = async () => {
    setCodesBusy(true);
    try {
      const res = await generateRecoveryCodes({});
      setNewCodes(res.codes);
      setRecoveryRemaining(res.codes.length);
      toast.success("10 codes de récupération générés");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Génération impossible");
    } finally {
      setCodesBusy(false);
    }
  };

  const copyCodes = () => {
    if (!newCodes) return;
    navigator.clipboard.writeText(newCodes.join("\n"));
    toast.success("Codes copiés");
  };

  const downloadCodes = () => {
    if (!newCodes) return;
    const blob = new Blob(
      [`Codes de récupération 2FA — ${user?.email ?? ""}\n\n${newCodes.join("\n")}\n`],
      {
        type: "text/plain",
      },
    );
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "codes-recuperation-2fa.txt";
    a.click();
    URL.revokeObjectURL(a.href);
  };

  useEffect(() => {
    loadFactors();
    loadRecoveryStatus();
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) {
        setSession({
          created_at: (data.session as any).created_at,
          expires_at: data.session.expires_at,
          aal: (data.session as any).aal,
        });
      }
    });
  }, []);

  const startEnroll = async () => {
    setBusy(true);
    const { data, error } = await supabase.auth.mfa.enroll({
      factorType: "totp",
      friendlyName: `TOTP ${new Date().toLocaleDateString("fr-FR")}`,
    });
    setBusy(false);
    if (error) return toast.error(error.message);
    setEnrollState({
      factorId: data.id,
      qr: (data.totp as any).qr_code,
      secret: (data.totp as any).secret,
    });
  };

  const verifyEnroll = async () => {
    if (!enrollState) return;
    setBusy(true);
    const ch = await supabase.auth.mfa.challenge({ factorId: enrollState.factorId });
    if (ch.error) {
      setBusy(false);
      return toast.error(ch.error.message);
    }
    const v = await supabase.auth.mfa.verify({
      factorId: enrollState.factorId,
      challengeId: ch.data.id,
      code,
    });
    setBusy(false);
    if (v.error) return toast.error(v.error.message);
    toast.success("2FA activée");
    setEnrollState(null);
    setCode("");
    loadFactors();
    regenerateCodes();
  };

  const openConfirm = (opts: Omit<ConfirmDialog, "open">) => {
    setTwoFaCode("");
    setConfirmDialog({ ...opts, open: true });
  };
  const closeConfirm = () => {
    setConfirmDialog((d) => ({ ...d, open: false }));
    setTwoFaCode("");
  };

  const verifyTotpThen = async (action: () => void | Promise<void>) => {
    const totp = factors.find((f) => f.factor_type === "totp" && f.status === "verified");
    if (!totp) {
      // 2FA optionnelle : si aucun facteur n'est actif, on exécute l'action directement.
      closeConfirm();
      await action();
      return;
    }
    if (twoFaCode.length !== 6) {
      toast.error("Saisissez le code 2FA à 6 chiffres.");
      return;
    }
    setTwoFaBusy(true);
    const ch = await supabase.auth.mfa.challenge({ factorId: totp.id });
    if (ch.error) {
      setTwoFaBusy(false);
      return toast.error(ch.error.message);
    }
    const v = await supabase.auth.mfa.verify({
      factorId: totp.id,
      challengeId: ch.data.id,
      code: twoFaCode,
    });
    setTwoFaBusy(false);
    if (v.error) return toast.error("Code 2FA invalide");
    closeConfirm();
    await action();
  };

  const removeFactor = async (id: string) => {
    openConfirm({
      title: "Désactiver ce facteur 2FA ?",
      description:
        "Vous devrez le reconfigurer pour retrouver l'accès à la double authentification sur cet appareil.",
      variant: "destructive",
      onConfirm: async () => {
        try {
          await removeMfaFactorFn({ data: { factorId: id } });
          toast.success("Facteur supprimé");
          loadFactors();
        } catch (e) {
          toast.error(e instanceof Error ? e.message : "Suppression impossible");
        }
      },
    });
  };

  const signOutOthers = async () => {
    openConfirm({
      title: "Déconnecter les autres sessions ?",
      description:
        "Toutes les sessions ouvertes sur d'autres appareils ou navigateurs seront immédiatement révoquées. Confirmez avec votre code 2FA.",
      require2fa: true,
      onConfirm: async () => {
        const { error } = await supabase.auth.signOut({ scope: "others" });
        if (error) return toast.error(error.message);
        toast.success("Autres sessions déconnectées");
      },
    });
  };

  const signOutAll = async () => {
    openConfirm({
      title: "Tout déconnecter ?",
      description:
        "Vous serez déconnecté de TOUS les appareils, y compris celui-ci. Confirmez avec votre code 2FA.",
      variant: "destructive",
      require2fa: true,
      onConfirm: async () => {
        await supabase.auth.signOut({ scope: "global" });
      },
    });
  };

  const hasTotp = factors.some((f) => f.factor_type === "totp" && f.status === "verified");

  return (
    <div className="space-y-6 max-w-3xl">
      <PageHeader
        title="Sécurité du compte"
        description="2FA, sessions actives et déconnexion à distance."
      />

      {hasRole("admin") && !hasTotp && (
        <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 rounded-2xl p-4 flex gap-3">
          <ShieldAlert className="size-5 text-amber-600 shrink-0" />
          <div className="text-sm">
            <strong>Recommandé :</strong> activez la double authentification (2FA) — votre compte
            administrateur a accès à des données sensibles.
          </div>
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Smartphone className="size-5" /> Double authentification (2FA)
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {factors.length === 0 && !enrollState && (
            <p className="text-sm text-muted-foreground">
              Aucun facteur 2FA configuré. Activez TOTP pour renforcer la sécurité de votre compte.
            </p>
          )}
          {factors.map((f) => (
            <div
              key={f.id}
              className="flex items-center justify-between border border-border rounded-lg p-3"
            >
              <div className="flex items-center gap-3">
                <ShieldCheck className="size-5 text-green-600" />
                <div>
                  <div className="font-medium text-sm">
                    {f.friendly_name || f.factor_type.toUpperCase()}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    <Badge variant={f.status === "verified" ? "default" : "secondary"}>
                      {f.status}
                    </Badge>
                  </div>
                </div>
              </div>
              <Button size="sm" variant="ghost" onClick={() => removeFactor(f.id)}>
                <Trash2 className="size-4 text-destructive" />
              </Button>
            </div>
          ))}

          {!enrollState ? (
            <Button onClick={startEnroll} disabled={busy}>
              Ajouter un facteur TOTP
            </Button>
          ) : (
            <div className="space-y-3 border border-border rounded-lg p-4">
              <div className="text-sm">
                Scannez ce QR code avec Google Authenticator, Authy ou 1Password :
              </div>
              <img src={enrollState.qr} alt="QR 2FA" className="size-48 bg-white p-2 rounded" />
              <div className="text-xs text-muted-foreground">
                Ou saisissez manuellement : <code className="font-mono">{enrollState.secret}</code>
              </div>
              <div className="flex gap-2">
                <Input
                  placeholder="Code à 6 chiffres"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  maxLength={6}
                  className="w-40"
                />
                <Button onClick={verifyEnroll} disabled={busy || code.length !== 6}>
                  Vérifier
                </Button>
                <Button
                  variant="ghost"
                  onClick={() => {
                    setEnrollState(null);
                    setCode("");
                  }}
                >
                  Annuler
                </Button>
              </div>
            </div>
          )}

          {hasTotp && (
            <div className="space-y-3 pt-3 border-t border-border/60">
              <div className="flex items-start justify-between gap-3">
                <div className="flex gap-2">
                  <KeyRound className="size-5 text-primary shrink-0 mt-0.5" />
                  <div>
                    <div className="font-medium text-sm">Codes de récupération</div>
                    <div className="text-xs text-muted-foreground">
                      {recoveryRemaining === null
                        ? "Statut indisponible"
                        : `${recoveryRemaining} code(s) inutilisé(s) — utilisables sur l'écran de connexion.`}
                    </div>
                  </div>
                </div>
                <Button size="sm" variant="outline" onClick={regenerateCodes} disabled={codesBusy}>
                  {recoveryRemaining ? "Régénérer" : "Générer"}
                </Button>
              </div>

              {newCodes && (
                <div className="rounded-lg border border-border p-3 space-y-3 bg-muted/40">
                  <p className="text-xs text-muted-foreground">
                    Conservez ces codes en lieu sûr : ils ne seront plus affichés. Chaque code
                    permet une seule connexion sans votre application d'authentification.
                  </p>
                  <div className="grid grid-cols-2 gap-2 font-mono text-sm">
                    {newCodes.map((c) => (
                      <div key={c} className="bg-background rounded px-2 py-1 text-center">
                        {c}
                      </div>
                    ))}
                  </div>
                  <div className="flex gap-2">
                    <Button size="sm" variant="secondary" onClick={copyCodes}>
                      <Copy className="size-4 mr-1" /> Copier
                    </Button>
                    <Button size="sm" variant="secondary" onClick={downloadCodes}>
                      <Download className="size-4 mr-1" /> Télécharger
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setNewCodes(null)}>
                      J'ai sauvegardé
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="text-xs text-muted-foreground pt-2 border-t border-border/60">
            Vous avez perdu l'accès à votre application d'authentification ?{" "}
            <a href="/mfa-recovery" className="text-primary hover:underline font-medium">
              Lancer la procédure de récupération
            </a>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <LogOut className="size-5" /> Sessions actives
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="border border-border rounded-lg p-3 text-sm">
            <div className="font-medium">Session actuelle (cet appareil)</div>
            <div className="text-xs text-muted-foreground mt-1">
              {user?.email} · Niveau d'authentification : {session?.aal ?? "aal1"}
              {session?.expires_at && (
                <> · Expire le {new Date(session.expires_at * 1000).toLocaleString("fr-FR")}</>
              )}
            </div>
          </div>
          <div className="text-xs text-muted-foreground">
            Pour des raisons de sécurité, vous pouvez révoquer toutes les autres sessions ouvertes
            sur d'autres appareils ou navigateurs.
          </div>
          <div className="flex gap-2 flex-wrap">
            <Button variant="outline" onClick={signOutOthers}>
              Déconnecter les autres sessions
            </Button>
            <Button variant="destructive" onClick={signOutAll}>
              Tout déconnecter
            </Button>
          </div>
        </CardContent>
      </Card>

      <Dialog
        open={confirmDialog.open}
        onOpenChange={(v) => setConfirmDialog((d) => ({ ...d, open: v }))}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{confirmDialog.title}</DialogTitle>
            <DialogDescription>{confirmDialog.description}</DialogDescription>
          </DialogHeader>
          {confirmDialog.require2fa && (
            <div className="space-y-2">
              {hasTotp ? (
                <>
                  <label className="text-sm font-medium flex items-center gap-2">
                    <ShieldCheck className="size-4 text-green-600" />
                    Code de double authentification
                  </label>
                  <Input
                    placeholder="Code à 6 chiffres"
                    value={twoFaCode}
                    onChange={(e) => setTwoFaCode(e.target.value.replace(/\D/g, ""))}
                    maxLength={6}
                    inputMode="numeric"
                    autoFocus
                  />
                </>
              ) : (
                <div className="bg-muted/50 border border-border rounded-lg p-3 text-sm flex gap-2">
                  <ShieldAlert className="size-4 text-muted-foreground shrink-0 mt-0.5" />
                  <span>
                    La double authentification est optionnelle et n'est pas activée sur ce compte.
                    Vous pouvez continuer, ou l'activer ci-dessus pour renforcer la sécurité.
                  </span>
                </div>
              )}
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={closeConfirm}>
              Annuler
            </Button>
            <Button
              variant={confirmDialog.variant === "destructive" ? "destructive" : "default"}
              disabled={
                (confirmDialog.require2fa && hasTotp && twoFaCode.length !== 6) || twoFaBusy
              }
              onClick={() => {
                if (confirmDialog.require2fa) {
                  verifyTotpThen(confirmDialog.onConfirm);
                } else {
                  closeConfirm();
                  confirmDialog.onConfirm();
                }
              }}
            >
              {twoFaBusy ? "Vérification…" : "Confirmer"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
