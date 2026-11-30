import { createFileRoute } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { useSchoolId } from "@/lib/school";
import { useAppSettings } from "@/lib/app-settings";
import { PageHeader } from "@/components/FormDialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { toast } from "sonner";
import { Save, Eye, RotateCcw } from "lucide-react";
import { printPayslip } from "@/lib/payslip-pdf";
import {
  DEFAULT_PAYSLIP_TEMPLATE,
  usePayslipTemplate,
  type PayslipTemplate,
} from "@/lib/payslip-template";

export const Route = createFileRoute("/_app/hr/payslip-template")({
  component: PayslipTemplatePage,
});

const TOGGLES: { key: keyof PayslipTemplate; label: string; hint: string }[] = [
  { key: "show_logo", label: "Logo de l'établissement", hint: "Affiché dans l'en-tête" },
  {
    key: "show_school_info",
    label: "Coordonnées de l'établissement",
    hint: "Adresse, téléphone, email",
  },
  { key: "show_ident", label: "Bloc identité salarié", hint: "Matricule, contrat, jours…" },
  { key: "show_bases", label: "Bloc Bases / Récap", hint: "Brut fiscal, non imposable, récap" },
  { key: "show_cumuls", label: "Cumuls annuels", hint: "Brut cumulé, IPRES, IPM, congés" },
  { key: "show_signatures", label: "Zones de signature", hint: "Employeur et employé" },
  { key: "round_net", label: "Arrondir le net à payer", hint: "À la centaine inférieure" },
];

const DEMO_PAYSLIP = {
  id: "demo0000-0000-0000-0000-000000000000",
  period_year: new Date().getFullYear(),
  period_month: new Date().getMonth() + 1,
  working_days: 26,
  worked_days: 24,
  absence_days: 2,
  holiday_worked_days: 1,
  base_salary: 250000,
  bonuses: 25000,
  overtime: 15000,
  holiday_bonus: 9600,
  gross: 299600,
  ipres_employee: 17376,
  ipm_employee: 8988,
  absence_deduction: 19200,
  total_deductions: 45564,
  net: 254036,
  employer_charges: 62000,
  total_cost: 361600,
  status: "draft",
  details: { daily_rate: 9600, ipres_pct: 5.8, ipres_base: 299600 },
  teachers: {
    full_name: "MOUSSA NDIAYE (exemple)",
    matricule: "DEMO-001",
    monthly_salary: 250000,
    employment_status: "CDI",
    subject: "Mathématiques",
    marital_status: "Marié",
    category: "B2",
  },
};

function PayslipTemplatePage() {
  const { hasRole } = useAuth();
  const isAdmin = hasRole("admin");
  const schoolId = useSchoolId();
  const qc = useQueryClient();
  const settings = useAppSettings();
  const { template, loading } = usePayslipTemplate();
  const [form, setForm] = useState<PayslipTemplate>(DEFAULT_PAYSLIP_TEMPLATE);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!loading) setForm(template);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, JSON.stringify(template)]);

  const set = <K extends keyof PayslipTemplate>(k: K, v: PayslipTemplate[K]) =>
    setForm((f) => ({ ...f, [k]: v }));

  const save = async () => {
    if (!schoolId) return toast.error("Établissement introuvable");
    setSaving(true);
    const payload = {
      school_id: schoolId,
      title: form.title || "Bulletin de Paie",
      primary_color: form.primary_color || null,
      show_logo: form.show_logo,
      show_school_info: form.show_school_info,
      show_ident: form.show_ident,
      show_bases: form.show_bases,
      show_cumuls: form.show_cumuls,
      show_signatures: form.show_signatures,
      signature_left_label: form.signature_left_label || "Signature employeur",
      signature_right_label: form.signature_right_label || "Signature employé",
      header_note: form.header_note || null,
      footer_note: form.footer_note || null,
      net_label: form.net_label || "Net à payer",
      net_sub_note: form.net_sub_note ?? "",
      legal_note: form.legal_note ?? "",
      convention_label: form.convention_label ?? "",
      round_net: form.round_net,
    };
    const { error } = await supabase
      .from("payslip_templates")
      .upsert(payload, { onConflict: "school_id" });
    setSaving(false);
    if (error) return toast.error(error.message);
    toast.success("Modèle de bulletin de paie enregistré");
    qc.invalidateQueries({ queryKey: ["payslip_template"] });
  };

  const preview = () =>
    printPayslip(
      DEMO_PAYSLIP,
      {
        school_name: settings.school_name,
        logo_url: settings.logo_url,
        address: settings.address,
        phone: settings.phone,
        email: settings.email,
        currency_symbol: settings.currency_symbol,
        pdf_primary_color: settings.pdf_primary_color,
      },
      form,
    );

  return (
    <div>
      <PageHeader
        title="Modèle de bulletin de paie"
        description="Composez le bulletin de paie propre à votre établissement."
        action={
          <div className="flex gap-2">
            <Button variant="outline" onClick={preview}>
              <Eye className="size-4" /> Aperçu
            </Button>
            {isAdmin && (
              <Button onClick={save} disabled={saving}>
                <Save className="size-4" /> Enregistrer
              </Button>
            )}
          </div>
        }
      />

      {!isAdmin && (
        <div className="mb-4 rounded-xl border border-border bg-secondary/40 p-3 text-sm text-muted-foreground">
          Consultation seule — seul un administrateur de l'établissement peut modifier le modèle.
        </div>
      )}

      <fieldset disabled={!isAdmin} className="space-y-6">
        <section className="bg-card rounded-2xl border border-border p-4 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">Présentation</h2>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => setForm({ ...DEFAULT_PAYSLIP_TEMPLATE })}
            >
              <RotateCcw className="size-4" /> Réinitialiser
            </Button>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <Label>Titre du document</Label>
              <Input value={form.title} onChange={(e) => set("title", e.target.value)} />
            </div>
            <div>
              <Label>Couleur principale</Label>
              <div className="flex gap-2">
                <Input
                  type="color"
                  className="w-14 p-1"
                  value={form.primary_color || settings.pdf_primary_color || "#0f2c5c"}
                  onChange={(e) => set("primary_color", e.target.value)}
                />
                <Input
                  value={form.primary_color ?? ""}
                  placeholder="Par défaut (paramètres PDF)"
                  onChange={(e) => set("primary_color", e.target.value || null)}
                />
              </div>
            </div>
            <div className="sm:col-span-3 grid gap-3 sm:grid-cols-2">
              <div>
                <Label>Note d'en-tête</Label>
                <Textarea
                  rows={2}
                  value={form.header_note ?? ""}
                  onChange={(e) => set("header_note", e.target.value)}
                  placeholder="Ex. République du Sénégal — NINEA / RC de l'établissement"
                />
              </div>
              <div>
                <Label>Mention de bas de bulletin</Label>
                <Textarea
                  rows={2}
                  value={form.footer_note ?? ""}
                  onChange={(e) => set("footer_note", e.target.value)}
                  placeholder="Ex. Bulletin à conserver sans limitation de durée."
                />
              </div>
              <div>
                <Label>Libellé du net</Label>
                <Input value={form.net_label} onChange={(e) => set("net_label", e.target.value)} />
              </div>
              <div>
                <Label>Sous-titre du net</Label>
                <Input
                  value={form.net_sub_note}
                  onChange={(e) => set("net_sub_note", e.target.value)}
                />
              </div>
              <div>
                <Label>Convention collective (par défaut)</Label>
                <Input
                  value={form.convention_label}
                  onChange={(e) => set("convention_label", e.target.value)}
                />
              </div>
              <div>
                <Label>Mention légale (pied de page)</Label>
                <Input
                  value={form.legal_note}
                  onChange={(e) => set("legal_note", e.target.value)}
                />
              </div>
              <div>
                <Label>Libellé signature (gauche)</Label>
                <Input
                  value={form.signature_left_label}
                  onChange={(e) => set("signature_left_label", e.target.value)}
                />
              </div>
              <div>
                <Label>Libellé signature (droite)</Label>
                <Input
                  value={form.signature_right_label}
                  onChange={(e) => set("signature_right_label", e.target.value)}
                />
              </div>
            </div>
          </div>
        </section>

        <section className="bg-card rounded-2xl border border-border p-4">
          <h2 className="font-semibold mb-3">Blocs affichés</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {TOGGLES.map((t) => (
              <label
                key={String(t.key)}
                className="flex items-center justify-between gap-3 rounded-xl border border-border p-3"
              >
                <span>
                  <span className="block text-sm font-medium">{t.label}</span>
                  <span className="block text-xs text-muted-foreground">{t.hint}</span>
                </span>
                <Switch
                  checked={Boolean(form[t.key])}
                  onCheckedChange={(c) => set(t.key, c as PayslipTemplate[typeof t.key])}
                />
              </label>
            ))}
          </div>
        </section>
      </fieldset>
    </div>
  );
}
