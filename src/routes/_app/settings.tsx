import { createFileRoute, Navigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { useSchool } from "@/lib/school";
import { PageHeader } from "@/components/FormDialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import { Upload, Save, Image as ImageIcon, Eye, Sun, Moon, Monitor } from "lucide-react";
import { useTheme } from "@/lib/theme";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { printBulletin, setPdfBranding } from "@/lib/print";

export const Route = createFileRoute("/_app/settings")({
  component: SettingsPage,
});

const CURRENCIES = [
  { code: "EUR", symbol: "€", label: "Euro (€)" },
  { code: "USD", symbol: "$", label: "Dollar US ($)" },
  { code: "XOF", symbol: "FCFA", label: "Franc CFA (FCFA)" },
  { code: "XAF", symbol: "FCFA", label: "Franc CFA Afrique centrale (FCFA)" },
  { code: "MAD", symbol: "DH", label: "Dirham marocain (DH)" },
  { code: "DZD", symbol: "DA", label: "Dinar algérien (DA)" },
  { code: "TND", symbol: "DT", label: "Dinar tunisien (DT)" },
  { code: "CDF", symbol: "FC", label: "Franc congolais (FC)" },
  { code: "CAD", symbol: "$", label: "Dollar canadien ($)" },
  { code: "CHF", symbol: "CHF", label: "Franc suisse (CHF)" },
  { code: "GBP", symbol: "£", label: "Livre sterling (£)" },
];

function SettingsPage() {
  const { hasRole, loading, rolesLoading } = useAuth();
  const { school, schoolId } = useSchool();
  const qc = useQueryClient();
  const isAdmin = hasRole("admin");

  const { data, isLoading } = useQuery({
    queryKey: ["app_settings"],
    queryFn: async () => {
      const { data, error } = await supabase.from("app_settings").select("*").maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  const [form, setForm] = useState({
    school_name: "",
    currency: "EUR",
    currency_symbol: "€",
    logo_url: "",
    address: "",
    phone: "",
    email: "",
    academic_year: "2025-2026",
    pdf_primary_color: "#3b5bdb",
    pdf_header_text: "",
    pdf_footer_text: "",
    pdf_show_logo: true,
    pdf_show_school_info: true,
    meal_fee_monthly: 0,
  });
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    if (data) {
      setForm({
        school_name: data.school_name ?? "",
        currency: data.currency ?? "EUR",
        currency_symbol: data.currency_symbol ?? "€",
        logo_url: data.logo_url ?? "",
        address: data.address ?? "",
        phone: data.phone ?? "",
        email: data.email ?? "",
        academic_year: data.academic_year ?? "2025-2026",
        pdf_primary_color: data.pdf_primary_color ?? "#3b5bdb",
        pdf_header_text: data.pdf_header_text ?? "",
        pdf_footer_text: data.pdf_footer_text ?? "",
        pdf_show_logo: data.pdf_show_logo ?? true,
        pdf_show_school_info: data.pdf_show_school_info ?? true,
        meal_fee_monthly: Number((data as any).meal_fee_monthly ?? 0),
      });
    }
  }, [data]);

  if (loading || rolesLoading) return null;
  if (!isAdmin) return <Navigate to="/unauthorized" />;

  const handleLogoUpload = async (file: File) => {
    setUploading(true);
    try {
      const ext = file.name.split(".").pop();
      const path = `logo-${Date.now()}.${ext}`;
      const { error } = await supabase.storage
        .from("branding")
        .upload(path, file, { upsert: true });
      if (error) throw error;
      const { data: urlData } = supabase.storage.from("branding").getPublicUrl(path);
      setForm((f) => ({ ...f, logo_url: urlData.publicUrl }));
      toast.success("Logo téléversé");
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setUploading(false);
    }
  };

  const save = async () => {
    setBusy(true);
    const { error } = await supabase
      .from("app_settings")
      .update({ ...form, updated_at: new Date().toISOString() })
      .eq("school_id", schoolId!);
    setBusy(false);
    if (error) return toast.error(error.message);
    toast.success("Paramètres enregistrés");
    qc.invalidateQueries({ queryKey: ["app_settings"] });
  };

  return (
    <div className="max-w-3xl">
      <PageHeader
        title="Paramètres"
        description="Personnalisez l'identité et la configuration de votre école."
      />

      {isLoading ? (
        <p className="text-muted-foreground">Chargement…</p>
      ) : (
        <div className="space-y-6">
          {/* Identité */}
          <section className="bg-card rounded-2xl border border-border p-5 space-y-4">
            <h2 className="font-semibold">Identité de l'école</h2>

            <div>
              <Label>Logo</Label>
              <div className="flex items-center gap-4 mt-2">
                <div className="size-20 rounded-xl bg-secondary border border-border grid place-items-center overflow-hidden">
                  {form.logo_url ? (
                    <img src={form.logo_url} alt="logo" className="size-full object-contain" />
                  ) : (
                    <ImageIcon className="size-8 text-muted-foreground" />
                  )}
                </div>
                <div>
                  <input
                    id="logo-input"
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleLogoUpload(f);
                    }}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    disabled={uploading}
                    onClick={() => document.getElementById("logo-input")?.click()}
                  >
                    <Upload className="size-4" />
                    {uploading ? "Téléversement…" : "Changer le logo"}
                  </Button>
                  {form.logo_url && (
                    <Button
                      type="button"
                      variant="ghost"
                      className="ml-2"
                      onClick={() => setForm((f) => ({ ...f, logo_url: "" }))}
                    >
                      Retirer
                    </Button>
                  )}
                </div>
              </div>
            </div>

            {school && (
              <div className="rounded-xl border border-border bg-muted/40 p-4">
                <p className="text-sm font-medium">Code de votre établissement</p>
                <p className="text-xs text-muted-foreground mt-1">
                  Communiquez ce code aux membres de votre établissement : il leur permet de
                  rejoindre vos données lors de la création de leur compte.
                </p>
                <div className="mt-3 flex items-center gap-2">
                  <code className="px-3 py-2 rounded-lg bg-background border border-border font-mono text-sm">
                    {school.code}
                  </code>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      navigator.clipboard.writeText(school.code);
                      toast.success("Code copié");
                    }}
                  >
                    Copier
                  </Button>
                </div>
              </div>
            )}

            <div>
              <Label htmlFor="school_name">Nom de l'école</Label>
              <Input
                id="school_name"
                value={form.school_name}
                onChange={(e) => setForm({ ...form, school_name: e.target.value })}
              />
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <Label htmlFor="phone">Téléphone</Label>
                <Input
                  id="phone"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                />
              </div>
              <div>
                <Label htmlFor="email">Email</Label>
                <Input
                  id="email"
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                />
              </div>
            </div>

            <div>
              <Label htmlFor="address">Adresse</Label>
              <Input
                id="address"
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
              />
            </div>
          </section>

          {/* Apparence */}
          <ThemeSection />

          {/* Configuration */}
          <section className="bg-card rounded-2xl border border-border p-5 space-y-4">
            <h2 className="font-semibold">Configuration</h2>

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <Label>Devise</Label>
                <Select
                  value={form.currency}
                  onValueChange={(code) => {
                    const c = CURRENCIES.find((x) => x.code === code);
                    setForm({
                      ...form,
                      currency: code,
                      currency_symbol: c?.symbol ?? code,
                    });
                  }}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {CURRENCIES.map((c) => (
                      <SelectItem key={c.code} value={c.code}>
                        {c.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label htmlFor="currency_symbol">Symbole monétaire</Label>
                <Input
                  id="currency_symbol"
                  value={form.currency_symbol}
                  onChange={(e) => setForm({ ...form, currency_symbol: e.target.value })}
                />
              </div>
            </div>

            <div>
              <Label htmlFor="academic_year">Année scolaire par défaut</Label>
              <Input
                id="academic_year"
                value={form.academic_year}
                onChange={(e) => setForm({ ...form, academic_year: e.target.value })}
              />
              <p className="text-xs text-muted-foreground mt-1">
                Année utilisée par défaut pour les nouveaux utilisateurs. Chaque utilisateur peut
                conserver son année active depuis le sélecteur du menu latéral — la modifier ici
                n'interrompt pas une saisie en cours.
              </p>
            </div>

            <div>
              <Label htmlFor="meal_fee_monthly">Frais de restauration mensuels</Label>
              <Input
                id="meal_fee_monthly"
                type="number"
                step="0.01"
                min="0"
                value={form.meal_fee_monthly}
                onChange={(e) => setForm({ ...form, meal_fee_monthly: Number(e.target.value) })}
              />
              <p className="text-xs text-muted-foreground mt-1">
                Tarif appliqué à chaque élève inscrit à la cantine.
              </p>
            </div>
          </section>

          {/* Personnalisation PDF */}
          <section className="bg-card rounded-2xl border border-border p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold">Personnalisation des PDF</h2>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setPdfBranding({
                    school_name: form.school_name,
                    logo_url: form.logo_url || null,
                    address: form.address,
                    phone: form.phone,
                    email: form.email,
                    pdf_primary_color: form.pdf_primary_color,
                    pdf_header_text: form.pdf_header_text,
                    pdf_footer_text: form.pdf_footer_text,
                    pdf_show_logo: form.pdf_show_logo,
                    pdf_show_school_info: form.pdf_show_school_info,
                  });
                  printBulletin({
                    title: "Aperçu du modèle PDF",
                    headerRight: `Année ${form.academic_year}`,
                    columns: ["#", "Exemple", "Valeur"],
                    rows: [
                      [1, "Élève", "Jean Dupont"],
                      [2, "Classe", "CM2"],
                      [3, "Montant", `1 200 ${form.currency_symbol}`],
                    ],
                    footer: "Aperçu — non officiel",
                  });
                }}
              >
                <Eye className="size-4" /> Aperçu
              </Button>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <Label htmlFor="pdf_primary_color">Couleur principale</Label>
                <div className="flex gap-2 items-center">
                  <Input
                    id="pdf_primary_color"
                    type="color"
                    className="w-16 h-10 p-1"
                    value={form.pdf_primary_color}
                    onChange={(e) => setForm({ ...form, pdf_primary_color: e.target.value })}
                  />
                  <Input
                    value={form.pdf_primary_color}
                    onChange={(e) => setForm({ ...form, pdf_primary_color: e.target.value })}
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between rounded-lg border border-border p-3">
              <div>
                <Label>Afficher le logo</Label>
                <p className="text-xs text-muted-foreground">
                  Affiche le logo de l'école dans l'en-tête du PDF.
                </p>
              </div>
              <Switch
                checked={form.pdf_show_logo}
                onCheckedChange={(v) => setForm({ ...form, pdf_show_logo: v })}
              />
            </div>

            <div className="flex items-center justify-between rounded-lg border border-border p-3">
              <div>
                <Label>Afficher les coordonnées de l'école</Label>
                <p className="text-xs text-muted-foreground">
                  Adresse, téléphone et email sous le nom de l'école.
                </p>
              </div>
              <Switch
                checked={form.pdf_show_school_info}
                onCheckedChange={(v) => setForm({ ...form, pdf_show_school_info: v })}
              />
            </div>

            <div>
              <Label htmlFor="pdf_header_text">Texte d'en-tête (optionnel)</Label>
              <Input
                id="pdf_header_text"
                placeholder="Ex. Ministère de l'Éducation — République du …"
                value={form.pdf_header_text}
                onChange={(e) => setForm({ ...form, pdf_header_text: e.target.value })}
              />
            </div>

            <div>
              <Label htmlFor="pdf_footer_text">Texte de pied de page (optionnel)</Label>
              <Textarea
                id="pdf_footer_text"
                rows={2}
                placeholder="Ex. Document généré automatiquement — ne pas répondre."
                value={form.pdf_footer_text}
                onChange={(e) => setForm({ ...form, pdf_footer_text: e.target.value })}
              />
            </div>
          </section>

          <div className="flex justify-end">
            <Button onClick={save} disabled={busy}>
              <Save className="size-4" />
              {busy ? "Enregistrement…" : "Enregistrer"}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

function ThemeSection() {
  const { theme, setTheme } = useTheme();
  const opts: { value: "light" | "dark" | "system"; label: string; icon: any }[] = [
    { value: "light", label: "Clair", icon: Sun },
    { value: "dark", label: "Sombre", icon: Moon },
    { value: "system", label: "Système", icon: Monitor },
  ];
  return (
    <section className="bg-card rounded-2xl border border-border p-5 space-y-4">
      <h2 className="font-semibold">Apparence</h2>
      <p className="text-sm text-muted-foreground">Choisissez le thème de l'application.</p>
      <div className="grid grid-cols-3 gap-2">
        {opts.map((o) => {
          const Icon = o.icon;
          const active = theme === o.value;
          return (
            <button
              key={o.value}
              type="button"
              onClick={() => setTheme(o.value)}
              className={`flex flex-col items-center gap-2 rounded-xl border p-4 transition-colors ${
                active ? "border-primary bg-primary/10" : "border-border hover:bg-secondary"
              }`}
            >
              <Icon className="size-5" />
              <span className="text-sm font-medium">{o.label}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
