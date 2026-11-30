import { createFileRoute, Navigate, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { MfaChallenge } from "@/components/MfaChallenge";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { GraduationCap, MailCheck } from "lucide-react";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { signupWithWhatsApp, requestPasswordCodeWhatsApp } from "@/lib/whatsapp-auth.functions";

export const Route = createFileRoute("/login")({
  head: () => ({
    meta: [
      { title: "Connexion et inscription | Sunujang" },
      {
        name: "description",
        content:
          "Créez votre compte Sunujang ou connectez-vous à l’espace de gestion de votre établissement.",
      },
      { property: "og:title", content: "Connexion et inscription | Sunujang" },
      {
        property: "og:description",
        content:
          "Rejoignez votre établissement ou créez votre compte de gestion scolaire Sunujang.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Login,
});

type Mode = "login" | "signup" | "forgot";

function Login() {
  const { user, loading } = useAuth();
  const nav = useNavigate();
  const [mode, setMode] = useState<Mode>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [name, setName] = useState("");
  const [schoolCode, setSchoolCode] = useState("");
  const [schoolName, setSchoolName] = useState("");
  const [joinExisting, setJoinExisting] = useState(true);
  const [busy, setBusy] = useState(false);
  const [hasAdmin, setHasAdmin] = useState<boolean | null>(null);
  const [signupSentTo, setSignupSentTo] = useState<string | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [mfaEmail, setMfaEmail] = useState<string | null>(null);
  const [channel, setChannel] = useState<"email" | "whatsapp">("email");
  const [phone, setPhone] = useState("");
  const [codeStep, setCodeStep] = useState<{ email: string; type: "signup" | "recovery" } | null>(
    null,
  );
  const [code, setCode] = useState("");
  const signupWa = useServerFn(signupWithWhatsApp);
  const forgotWa = useServerFn(requestPasswordCodeWhatsApp);

  useEffect(() => {
    supabase.rpc("has_any_admin").then(({ data }) => setHasAdmin(!!data));
  }, []);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = window.setInterval(() => setResendCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => window.clearInterval(t);
  }, [resendCooldown]);

  if (loading) return null;
  if (user && !mfaEmail && !busy) return <Navigate to="/dashboard" />;

  const passwordChecks = {
    length: password.length >= 8,
    upper: /[A-Z]/.test(password),
    lower: /[a-z]/.test(password),
    digit: /\d/.test(password),
    special: /[^A-Za-z0-9]/.test(password),
  };
  const isStrongPassword = Object.values(passwordChecks).every(Boolean);
  const passwordsMatch = password === confirmPassword;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === "signup" && !isStrongPassword) {
      toast.error("Le mot de passe ne respecte pas les exigences de sécurité.");
      return;
    }
    if (mode === "signup" && joinExisting && !schoolCode.trim()) {
      toast.error("Saisissez le code de votre établissement.");
      return;
    }
    if (mode === "signup" && !joinExisting && !schoolName.trim()) {
      toast.error("Saisissez le nom de votre établissement.");
      return;
    }
    if (mode === "signup" && !passwordsMatch) {
      toast.error("Les mots de passe ne correspondent pas.");
      return;
    }
    setBusy(true);
    try {
      if (mode === "signup" && channel === "whatsapp") {
        await signupWa({
          data: {
            email,
            password,
            phone,
            full_name: name,
            ...(joinExisting
              ? { school_code: schoolCode.trim() }
              : { school_name: schoolName.trim() }),
          },
        });
        toast.success("Code envoyé sur WhatsApp.");
        setCode("");
        setCodeStep({ email, type: "signup" });
      } else if (mode === "forgot" && channel === "whatsapp") {
        await forgotWa({ data: { email } });
        toast.success("Si un numéro WhatsApp est lié à ce compte, un code vient d'être envoyé.");
        setCode("");
        setCodeStep({ email, type: "recovery" });
      } else if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: {
              full_name: name,
              ...(joinExisting
                ? { school_code: schoolCode.trim() }
                : { school_name: schoolName.trim() }),
            },
            emailRedirectTo: `${window.location.origin}/dashboard`,
          },
        });
        if (error) throw error;
        if (data.session) {
          toast.success("Compte créé ! Vous êtes connecté.");
          nav({ to: "/dashboard" });
        } else {
          setSignupSentTo(email);
        }
      } else if (mode === "login") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
        if (aal?.nextLevel === "aal2" && aal.nextLevel !== aal.currentLevel) {
          setPassword("");
          setMfaEmail(email);
          return;
        }
        nav({ to: "/dashboard" });
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/reset-password`,
        });
        if (error) throw error;
        toast.success("Email de réinitialisation envoyé. Consultez votre boîte mail.");
        setMode("login");
      }
    } catch (err: any) {
      toast.error(err.message ?? "Erreur");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-dvh grid grid-cols-[minmax(0,1fr)] lg:grid-cols-2 bg-background">
      <div className="hidden min-w-0 lg:flex flex-col justify-between p-8 xl:p-12 bg-gradient-to-br from-primary to-primary/70 text-primary-foreground">
        <div className="flex items-center gap-2">
          <GraduationCap className="size-7" />
          <span className="text-xl font-semibold">Sunujang</span>
        </div>
        <div>
          <h2 className="text-4xl font-bold leading-tight">
            Une école bien organisée,
            <br />
            des familles rassurées.
          </h2>
          <p className="mt-4 opacity-90">Bulletins, paiements, salaires : tout est centralisé.</p>
        </div>
        <p className="text-sm opacity-75">© Sunujang</p>
      </div>

      <div className="flex min-w-0 items-start justify-center px-4 py-6 sm:px-8 sm:py-10 lg:items-center lg:px-6 xl:px-12">
        <div className="my-auto w-full min-w-0 max-w-md break-words [&_input]:min-w-0 [&_input]:text-base sm:[&_input]:text-sm">
          <div className="lg:hidden mb-6 sm:mb-8 flex min-w-0 items-center gap-2">
            <div className="size-9 shrink-0 rounded-xl bg-primary text-primary-foreground grid place-items-center">
              <GraduationCap className="size-5" />
            </div>
            <span className="font-semibold text-lg">Sunujang</span>
          </div>

          {mfaEmail ? (
            <MfaChallenge
              email={mfaEmail}
              onVerified={() => nav({ to: "/dashboard" })}
              onCancel={() => setMfaEmail(null)}
              onRecover={() => nav({ to: "/mfa-recovery" })}
            />
          ) : codeStep ? (
            <form
              className="space-y-4 py-6"
              onSubmit={async (e) => {
                e.preventDefault();
                setBusy(true);
                try {
                  const { error } = await supabase.auth.verifyOtp({
                    email: codeStep.email,
                    token: code.trim(),
                    type: codeStep.type,
                  });
                  if (error) throw error;
                  if (codeStep.type === "recovery") {
                    nav({ to: "/reset-password" });
                  } else {
                    toast.success("Compte validé !");
                    nav({ to: "/dashboard" });
                  }
                } catch (err: any) {
                  toast.error(err.message ?? "Code invalide ou expiré.");
                } finally {
                  setBusy(false);
                }
              }}
            >
              <h1 className="text-2xl font-bold">Code WhatsApp</h1>
              <p className="text-sm text-muted-foreground">
                Saisissez le code à 6 chiffres reçu sur WhatsApp pour{" "}
                {codeStep.type === "signup"
                  ? "valider votre inscription"
                  : "changer votre mot de passe"}
                .
              </p>
              <Input
                inputMode="numeric"
                autoComplete="one-time-code"
                placeholder="123456"
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 10))}
                required
              />
              <Button type="submit" className="w-full" disabled={busy || code.length < 6}>
                {busy ? "..." : "Valider le code"}
              </Button>
              <Button
                type="button"
                variant="outline"
                className="w-full"
                onClick={() => {
                  setCodeStep(null);
                  setMode("login");
                }}
              >
                Retour à la connexion
              </Button>
            </form>
          ) : signupSentTo ? (
            <div className="text-center space-y-4 py-6">
              <div className="mx-auto size-14 rounded-full bg-primary/10 text-primary grid place-items-center">
                <MailCheck className="size-7" />
              </div>
              <h1 className="text-2xl font-bold">Vérifiez votre boîte mail</h1>
              <p className="text-sm text-muted-foreground">
                Un email de confirmation a été envoyé à <strong>{signupSentTo}</strong>. Cliquez sur
                le lien dans cet email pour activer votre compte avant de vous connecter.
              </p>
              <p className="text-xs text-muted-foreground">
                Pensez à vérifier vos spams si vous ne le voyez pas.
              </p>
              <Button
                className="w-full"
                disabled={busy || resendCooldown > 0}
                onClick={async () => {
                  if (!signupSentTo) return;
                  setBusy(true);
                  try {
                    const { error } = await supabase.auth.resend({
                      type: "signup",
                      email: signupSentTo,
                      options: { emailRedirectTo: `${window.location.origin}/dashboard` },
                    });
                    if (error) throw error;
                    toast.success("Email de confirmation renvoyé.");
                    setResendCooldown(60);
                  } catch (err: any) {
                    toast.error(err.message ?? "Impossible de renvoyer l'email.");
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                {resendCooldown > 0
                  ? `Renvoyer dans ${resendCooldown}s`
                  : busy
                    ? "Envoi..."
                    : "Renvoyer l'email de confirmation"}
              </Button>
              <Button
                variant="outline"
                className="w-full"
                onClick={() => {
                  setSignupSentTo(null);
                  setMode("login");
                  setPassword("");
                  setConfirmPassword("");
                }}
              >
                Retour à la connexion
              </Button>
            </div>
          ) : (
            <>
              <h1 className="text-2xl font-bold">
                {mode === "login"
                  ? "Connexion"
                  : mode === "signup"
                    ? "Créer un compte"
                    : "Mot de passe oublié"}
              </h1>
              <p className="text-sm text-muted-foreground mt-1">
                {mode === "login"
                  ? "Accédez à votre espace de gestion."
                  : mode === "signup"
                    ? hasAdmin === false
                      ? "Le premier compte créé devient administrateur."
                      : "Créez votre compte pour accéder à l'application."
                    : "Saisissez votre email pour recevoir un lien de réinitialisation."}
              </p>

              <form onSubmit={submit} className="mt-6 sm:mt-8 space-y-4">
                {mode === "signup" && (
                  <>
                    <div>
                      <Label htmlFor="name">Nom complet</Label>
                      <Input
                        id="name"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        required
                      />
                    </div>
                    <div className="min-w-0 rounded-xl border border-border p-3 space-y-3">
                      <div className="grid grid-cols-[minmax(0,1fr)] gap-2 sm:grid-cols-2">
                        <Button
                          type="button"
                          size="sm"
                          variant={joinExisting ? "default" : "outline"}
                          className="h-auto min-h-10 min-w-0 whitespace-normal px-3 py-2 text-center leading-snug"
                          onClick={() => setJoinExisting(true)}
                        >
                          Rejoindre un établissement
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant={!joinExisting ? "default" : "outline"}
                          className="h-auto min-h-10 min-w-0 whitespace-normal px-3 py-2 text-center leading-snug"
                          onClick={() => setJoinExisting(false)}
                        >
                          Créer un établissement
                        </Button>
                      </div>
                      {joinExisting ? (
                        <div>
                          <Label htmlFor="school_code">Code établissement</Label>
                          <Input
                            id="school_code"
                            placeholder="ETAB-XXXXXX"
                            value={schoolCode}
                            onChange={(e) => setSchoolCode(e.target.value.toUpperCase())}
                          />
                          <p className="text-xs text-muted-foreground mt-1">
                            Fourni par l'administrateur de votre établissement.
                          </p>
                        </div>
                      ) : (
                        <div>
                          <Label htmlFor="new_school_name">Nom de l'établissement</Label>
                          <Input
                            id="new_school_name"
                            value={schoolName}
                            onChange={(e) => setSchoolName(e.target.value)}
                          />
                          <p className="text-xs text-muted-foreground mt-1">
                            Vous en devenez l'administrateur, avec des données totalement séparées.
                          </p>
                        </div>
                      )}
                    </div>
                  </>
                )}
                <div>
                  <Label htmlFor="email">Email</Label>
                  <Input
                    id="email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                  />
                </div>
                {mode !== "login" && (
                  <div>
                    <Label>
                      {mode === "signup" ? "Recevoir le code de validation par" : "Recevoir par"}
                    </Label>
                    <div className="mt-1 grid grid-cols-2 gap-2">
                      <Button
                        type="button"
                        size="sm"
                        className="flex-1"
                        variant={channel === "email" ? "default" : "outline"}
                        onClick={() => setChannel("email")}
                      >
                        Email
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        className="flex-1"
                        variant={channel === "whatsapp" ? "default" : "outline"}
                        onClick={() => setChannel("whatsapp")}
                      >
                        WhatsApp
                      </Button>
                    </div>
                    {channel === "whatsapp" && mode === "signup" && (
                      <div className="mt-3">
                        <Label htmlFor="phone">Numéro WhatsApp</Label>
                        <Input
                          id="phone"
                          type="tel"
                          placeholder="77 123 45 67"
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          required
                        />
                      </div>
                    )}
                    {channel === "whatsapp" && mode === "forgot" && (
                      <p className="mt-1 text-xs text-muted-foreground">
                        Le code sera envoyé au numéro WhatsApp enregistré sur votre compte.
                      </p>
                    )}
                  </div>
                )}
                {mode !== "forgot" && (
                  <div>
                    <div className="flex items-center justify-between">
                      <Label htmlFor="password">Mot de passe</Label>
                      {mode === "login" && (
                        <button
                          type="button"
                          onClick={() => setMode("forgot")}
                          className="text-xs text-primary hover:underline"
                        >
                          Mot de passe oublié ?
                        </button>
                      )}
                    </div>
                    <Input
                      id="password"
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                      minLength={mode === "signup" ? 8 : 6}
                    />
                    {mode === "signup" && (
                      <ul className="mt-2 space-y-1 text-xs">
                        {[
                          { ok: passwordChecks.length, label: "Au moins 8 caractères" },
                          { ok: passwordChecks.upper, label: "Une lettre majuscule" },
                          { ok: passwordChecks.lower, label: "Une lettre minuscule" },
                          { ok: passwordChecks.digit, label: "Un chiffre" },
                          { ok: passwordChecks.special, label: "Un caractère spécial" },
                        ].map((c) => (
                          <li
                            key={c.label}
                            className={c.ok ? "text-green-600" : "text-muted-foreground"}
                          >
                            {c.ok ? "✓" : "•"} {c.label}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
                {mode === "signup" && (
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
                    {confirmPassword.length > 0 && !passwordsMatch && (
                      <p className="mt-1 text-xs text-destructive">
                        Les mots de passe ne correspondent pas.
                      </p>
                    )}
                  </div>
                )}
                <Button
                  type="submit"
                  className="w-full"
                  disabled={busy || (mode === "signup" && (!isStrongPassword || !passwordsMatch))}
                >
                  {busy
                    ? "..."
                    : mode === "login"
                      ? "Se connecter"
                      : mode === "signup"
                        ? "Créer mon compte"
                        : "Envoyer le lien"}
                </Button>
              </form>

              <p className="mt-6 text-sm text-center text-muted-foreground">
                {mode === "forgot" ? (
                  <button
                    className="text-primary hover:underline font-medium"
                    onClick={() => setMode("login")}
                  >
                    Retour à la connexion
                  </button>
                ) : (
                  <>
                    {mode === "login" ? "Pas de compte ?" : "Déjà inscrit ?"}{" "}
                    <button
                      className="text-primary hover:underline font-medium"
                      onClick={() => setMode(mode === "login" ? "signup" : "login")}
                    >
                      {mode === "login" ? "S'inscrire" : "Se connecter"}
                    </button>
                  </>
                )}
              </p>
              {mode === "login" && (
                <p className="mt-2 text-center text-xs text-muted-foreground">
                  Vous avez perdu votre application 2FA ?{" "}
                  <button
                    className="text-primary hover:underline font-medium"
                    onClick={() => nav({ to: "/mfa-recovery" })}
                  >
                    Récupérer l'accès
                  </button>
                </p>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
