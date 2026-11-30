import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { updateMyEmail, updateMyPassword } from "@/lib/profile.functions";
import { PageHeader } from "@/components/FormDialog";
import { PhotoUploader } from "@/components/PhotoUploader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Loader2, Save, KeyRound } from "lucide-react";

export const Route = createFileRoute("/_app/profile")({
  component: ProfilePage,
});

const profileSchema = z.object({
  full_name: z.string().trim().min(1, "Le nom est requis").max(100, "Max 100 caractères"),
  email: z.string().trim().email("Email invalide").max(255),
});

const passwordSchema = z
  .object({
    password: z.string().min(8, "Min 8 caractères").max(72, "Max 72 caractères"),
    confirm: z.string(),
  })
  .refine((d) => d.password === d.confirm, {
    message: "Les mots de passe ne correspondent pas",
    path: ["confirm"],
  });

function ProfilePage() {
  const { user, roles } = useAuth();
  const qc = useQueryClient();

  const { data: profile, isLoading } = useQuery({
    queryKey: ["my-profile", user?.id],
    enabled: !!user?.id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", user!.id)
        .single();
      if (error) throw error;
      return data;
    },
  });

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);

  const [pwd, setPwd] = useState("");
  const [pwdConfirm, setPwdConfirm] = useState("");
  const [savingPwd, setSavingPwd] = useState(false);

  useEffect(() => {
    if (profile) {
      setFullName(profile.full_name ?? "");
      setEmail(profile.email ?? user?.email ?? "");
      setAvatarUrl((profile as { avatar_url?: string | null }).avatar_url ?? null);
    }
  }, [profile, user?.email]);

  const saveProfile = async () => {
    const parsed = profileSchema.safeParse({ full_name: fullName, email });
    if (!parsed.success) {
      return toast.error(parsed.error.issues[0].message);
    }
    setSavingProfile(true);
    try {
      const { error: pErr } = await supabase
        .from("profiles")
        .update({
          full_name: parsed.data.full_name,
          email: parsed.data.email,
          avatar_url: avatarUrl,
        })
        .eq("id", user!.id);
      if (pErr) throw pErr;

      if (parsed.data.email !== user?.email) {
        await updateMyEmail({ data: { email: parsed.data.email } });
        toast.success("Email mis à jour");
      } else {
        toast.success("Profil mis à jour");
      }
      qc.invalidateQueries({ queryKey: ["my-profile"] });
      qc.invalidateQueries({ queryKey: ["my-profile-avatar"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erreur");
    } finally {
      setSavingProfile(false);
    }
  };

  const savePassword = async () => {
    const parsed = passwordSchema.safeParse({ password: pwd, confirm: pwdConfirm });
    if (!parsed.success) {
      return toast.error(parsed.error.issues[0].message);
    }
    setSavingPwd(true);
    try {
      await updateMyPassword({ data: { password: parsed.data.password } });
      toast.success("Mot de passe mis à jour");
      setPwd("");
      setPwdConfirm("");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erreur");
    } finally {
      setSavingPwd(false);
    }
  };

  if (isLoading) {
    return (
      <div className="text-muted-foreground flex items-center gap-2">
        <Loader2 className="size-4 animate-spin" /> Chargement…
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-2xl">
      <PageHeader title="Mon profil" description="Consultez et modifiez vos informations." />

      <Card>
        <CardHeader>
          <CardTitle>Informations personnelles</CardTitle>
          <CardDescription>Mettez à jour votre nom et votre adresse e-mail.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label>Photo</Label>
            <PhotoUploader
              value={avatarUrl}
              onChange={setAvatarUrl}
              fallback={fullName || email}
              folder="avatars"
            />
            <p className="text-xs text-muted-foreground">
              N'oubliez pas d'enregistrer pour appliquer le changement.
            </p>
          </div>

          <div className="space-y-2">
            <Label>Rôles</Label>
            <div className="flex flex-wrap gap-1.5">
              {roles.length === 0 && (
                <span className="text-sm text-muted-foreground">Aucun rôle attribué</span>
              )}
              {roles.map((r) => (
                <Badge key={r} variant="secondary" className="capitalize">
                  {r}
                </Badge>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="full_name">Nom complet</Label>
            <Input
              id="full_name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              maxLength={100}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="email">Email</Label>
            <Input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              maxLength={255}
            />
            <p className="text-xs text-muted-foreground">
              La modification est appliquée immédiatement, sans code de vérification.
            </p>
          </div>

          <Button onClick={saveProfile} disabled={savingProfile} className="gap-2">
            {savingProfile ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Save className="size-4" />
            )}
            Enregistrer
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Mot de passe</CardTitle>
          <CardDescription>Choisissez un mot de passe d'au moins 8 caractères.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="pwd">Nouveau mot de passe</Label>
            <Input
              id="pwd"
              type="password"
              value={pwd}
              onChange={(e) => setPwd(e.target.value)}
              autoComplete="new-password"
              maxLength={72}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="pwd2">Confirmer</Label>
            <Input
              id="pwd2"
              type="password"
              value={pwdConfirm}
              onChange={(e) => setPwdConfirm(e.target.value)}
              autoComplete="new-password"
              maxLength={72}
            />
          </div>
          <Button
            onClick={savePassword}
            disabled={savingPwd || !pwd || !pwdConfirm}
            className="gap-2"
          >
            {savingPwd ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <KeyRound className="size-4" />
            )}
            Mettre à jour
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
