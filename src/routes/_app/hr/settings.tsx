import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/FormDialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Save } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { useSchoolId } from "@/lib/school";
import { Navigate } from "@tanstack/react-router";
import { PayrollRulesManager } from "@/components/PayrollRulesManager";

export const Route = createFileRoute("/_app/hr/settings")({
  component: PayrollSettingsPage,
});

type Settings = {
  ipres_employee_pct: number;
  ipres_cadre_extra_pct: number;
  ipres_ceiling: number;
  ipm_employee_pct: number;
  ipres_employer_pct: number;
  ipres_cadre_employer_extra_pct: number;
  css_employer_pct: number;
  accident_employer_pct: number;
  ipm_employer_pct: number;
  cfce_employer_pct: number;
  formation_employer_pct: number;
  holiday_bonus_pct: number;
};

const FIELDS: { key: keyof Settings; label: string; group: string; suffix: string }[] = [
  { key: "ipres_employee_pct", label: "IPRES salarié", group: "Cotisations salarié", suffix: "%" },
  {
    key: "ipres_cadre_extra_pct",
    label: "IPRES cadre (supplément)",
    group: "Cotisations salarié",
    suffix: "%",
  },
  { key: "ipm_employee_pct", label: "IPM salarié", group: "Cotisations salarié", suffix: "%" },
  { key: "ipres_ceiling", label: "Plafond IPRES", group: "Cotisations salarié", suffix: "FCFA" },
  { key: "ipres_employer_pct", label: "IPRES employeur", group: "Charges employeur", suffix: "%" },
  {
    key: "ipres_cadre_employer_extra_pct",
    label: "IPRES cadre employeur (supplément)",
    group: "Charges employeur",
    suffix: "%",
  },
  {
    key: "css_employer_pct",
    label: "CSS (prestations familiales)",
    group: "Charges employeur",
    suffix: "%",
  },
  {
    key: "accident_employer_pct",
    label: "Accident du travail",
    group: "Charges employeur",
    suffix: "%",
  },
  { key: "ipm_employer_pct", label: "IPM employeur", group: "Charges employeur", suffix: "%" },
  { key: "cfce_employer_pct", label: "CFCE", group: "Charges employeur", suffix: "%" },
  {
    key: "formation_employer_pct",
    label: "Contribution formation pro.",
    group: "Charges employeur",
    suffix: "%",
  },
  { key: "holiday_bonus_pct", label: "Bonus jour férié travaillé", group: "Primes", suffix: "%" },
];

function PayrollSettingsPage() {
  const { hasRole } = useAuth();
  const schoolId = useSchoolId();
  const qc = useQueryClient();
  const [form, setForm] = useState<Settings | null>(null);
  const [saving, setSaving] = useState(false);

  const { data } = useQuery({
    queryKey: ["payroll-settings", schoolId],
    enabled: !!schoolId,
    queryFn: async () => {
      const { data } = await supabase
        .from("payroll_settings")
        .select("*")
        .eq("school_id", schoolId!)
        .maybeSingle();
      return data as Settings | null;
    },
  });

  useEffect(() => {
    if (data && !form) setForm(data);
  }, [data, form]);

  if (!hasRole("admin")) return <Navigate to="/hr" />;
  if (!form) return <div className="text-muted-foreground text-sm">Chargement…</div>;

  const save = async () => {
    setSaving(true);
    const { error } = await supabase
      .from("payroll_settings")
      .upsert({ school_id: schoolId!, ...form, updated_at: new Date().toISOString() });
    setSaving(false);
    if (error) toast.error(error.message);
    else {
      toast.success("Paramètres enregistrés");
      qc.invalidateQueries({ queryKey: ["payroll-settings"] });
    }
  };

  const groups = Array.from(new Set(FIELDS.map((f) => f.group)));

  return (
    <div>
      <PageHeader
        title="Paramètres de paie"
        description="Règles de calcul de la paie : cotisations salariales et patronales, impôts, retenues, plafonds, seuils, exonérations et dates de validité. Modifiables uniquement par l'administrateur."
      />
      <div className="mb-4">
        <PayrollRulesManager />
      </div>
      <h3 className="font-semibold text-sm mb-2">Paramètres historiques (repli)</h3>
      <p className="text-xs text-muted-foreground mb-3 max-w-3xl">
        Ces taux servent uniquement de repli lorsqu'aucune règle de paie active n'existe, ainsi que
        pour le bonus des jours fériés travaillés.
      </p>
      <div className="space-y-4 max-w-3xl">
        {groups.map((g) => (
          <div key={g} className="bg-card rounded-2xl border border-border p-4">
            <h3 className="font-semibold mb-3 text-sm">{g}</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {FIELDS.filter((f) => f.group === g).map((f) => (
                <div key={f.key}>
                  <Label className="text-xs">{f.label}</Label>
                  <div className="relative">
                    <Input
                      type="number"
                      step="0.01"
                      value={form[f.key]}
                      onChange={(e) => setForm({ ...form, [f.key]: Number(e.target.value) })}
                    />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
                      {f.suffix}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
        <Button onClick={save} disabled={saving}>
          <Save className="size-4 mr-1" /> {saving ? "Enregistrement…" : "Enregistrer"}
        </Button>
      </div>
    </div>
  );
}
