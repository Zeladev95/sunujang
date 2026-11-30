import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { generatePayroll } from "@/lib/payroll.functions";
import { PageHeader } from "@/components/FormDialog";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import { Play, CheckCircle2, Printer, Trash2 } from "lucide-react";
import { useAppSettings } from "@/lib/app-settings";
import { printPayslip } from "@/lib/payslip-pdf";
import { usePayslipTemplate } from "@/lib/payslip-template";
import { useConfirm } from "@/lib/confirm";

export const Route = createFileRoute("/_app/hr/payroll")({
  component: PayrollPage,
});

const MONTHS = [
  "Janvier",
  "Février",
  "Mars",
  "Avril",
  "Mai",
  "Juin",
  "Juillet",
  "Août",
  "Septembre",
  "Octobre",
  "Novembre",
  "Décembre",
];

type PayrollGenerationResult = {
  count: number;
  working_days: number;
};

function readPayrollGenerationResult(value: unknown): PayrollGenerationResult | null {
  let current = value;
  for (let depth = 0; depth < 3; depth++) {
    if (!current || typeof current !== "object") return null;
    const record = current as Record<string, unknown>;
    if (typeof record.count === "number" && typeof record.working_days === "number") {
      return { count: record.count, working_days: record.working_days };
    }
    current = record.result ?? record.data;
  }
  return null;
}

function PayrollPage() {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [busy, setBusy] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const confirm = useConfirm();
  const qc = useQueryClient();
  const settings = useAppSettings();
  const { template: payslipTpl } = usePayslipTemplate();
  const genFn = useServerFn(generatePayroll);

  const { data: payslips = [] } = useQuery({
    queryKey: ["payslips", year, month],
    queryFn: async () => {
      const { data } = await supabase
        .from("payslips")
        .select(
          "*, teachers(full_name, matricule, email, employment_status, category, subject, marital_status, id_number, dependents)",
        )
        .eq("period_year", year)
        .eq("period_month", month)
        .order("generated_at", { ascending: false });
      return data ?? [];
    },
  });

  const fmt = (n: number) =>
    new Intl.NumberFormat("fr-FR").format(n) + " " + (settings.currency_symbol || "€");

  const generate = async () => {
    setBusy(true);
    try {
      const raw: unknown = await genFn({ data: { year, month } });
      const result = readPayrollGenerationResult(raw);
      if (!result) {
        throw new Error(
          "La génération n'a pas reçu une réponse valide. Publiez l'application complète avec ses fonctions serveur, puis réessayez.",
        );
      }
      const { count, working_days: workingDays } = result;
      if (!count) {
        toast.warning(
          "Aucun bulletin généré : aucun enseignant actif trouvé pour cet établissement.",
        );
      } else {
        toast.success(`Paie générée pour ${count} enseignant(s) — ${workingDays} jours ouvrables`);
      }
      qc.invalidateQueries({ queryKey: ["payslips"] });
    } catch (e: any) {
      toast.error(e?.message ?? "Erreur");
    } finally {
      setBusy(false);
    }
  };

  const finalize = async (id: string) => {
    const { error } = await supabase.from("payslips").update({ status: "finalized" }).eq("id", id);
    if (error) toast.error(error.message);
    else {
      toast.success("Bulletin finalisé");
      qc.invalidateQueries({ queryKey: ["payslips"] });
    }
  };

  const remove = async (p: any) => {
    const ok = await confirm({
      title: "Supprimer le bulletin",
      description: `Le bulletin de ${p.teachers?.full_name ?? "cet enseignant"} pour ${MONTHS[p.period_month - 1]} ${p.period_year} sera supprimé définitivement.`,
      confirmLabel: "Supprimer",
      destructive: true,
    });
    if (!ok) return;
    setDeletingId(p.id);
    try {
      const { data, error } = await supabase.from("payslips").delete().eq("id", p.id).select("id");
      if (error) throw error;
      if (!data || data.length === 0) {
        toast.error("Suppression refusée : droits insuffisants sur ce bulletin.");
        return;
      }
      toast.success("Bulletin supprimé");
      qc.invalidateQueries({ queryKey: ["payslips"] });
    } catch (e: any) {
      toast.error(e?.message ?? "Suppression impossible");
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div>
      <PageHeader
        title="Génération de paie"
        description="Calcul automatique des bulletins (cotisations sénégalaises IPRES + IPM)."
      />

      <div className="bg-card rounded-2xl border border-border p-4 mb-4 flex items-end gap-3 flex-wrap">
        <div>
          <div className="text-xs text-muted-foreground mb-1">Mois</div>
          <Select value={String(month)} onValueChange={(v) => setMonth(Number(v))}>
            <SelectTrigger className="w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {MONTHS.map((m, i) => (
                <SelectItem key={i} value={String(i + 1)}>
                  {m}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <div className="text-xs text-muted-foreground mb-1">Année</div>
          <Select value={String(year)} onValueChange={(v) => setYear(Number(v))}>
            <SelectTrigger className="w-32">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {[year - 1, year, year + 1].map((y) => (
                <SelectItem key={y} value={String(y)}>
                  {y}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <Button onClick={generate} disabled={busy}>
          <Play className="size-4 mr-1" /> {busy ? "Calcul…" : "Générer paie automatique"}
        </Button>
      </div>

      <div className="bg-card rounded-2xl border border-border overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-secondary/50">
            <tr>
              <th className="text-left p-3">Enseignant</th>
              <th className="p-3">J. trav.</th>
              <th className="p-3">Abs.</th>
              <th className="p-3">Brut</th>
              <th className="p-3">Retenues</th>
              <th className="p-3">Net</th>
              <th className="p-3">Net à payer</th>
              <th className="p-3">Coût emp.</th>
              <th className="p-3">Statut</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {payslips.map((p: any) => (
              <tr key={p.id} className="border-t border-border">
                <td className="p-3 font-medium">
                  {p.teachers?.full_name ?? "—"}
                  {p.teachers?.matricule && (
                    <span className="ml-2 text-xs text-muted-foreground font-mono">
                      #{p.teachers.matricule}
                    </span>
                  )}
                </td>
                <td className="p-3 text-center">
                  {p.worked_days}/{p.working_days}
                </td>
                <td className="p-3 text-center">{p.absence_days}</td>
                <td className="p-3 text-right">{fmt(Number(p.gross))}</td>
                <td className="p-3 text-right text-destructive">
                  −{fmt(Number(p.total_deductions))}
                </td>
                <td className="p-3 text-right font-semibold">{fmt(Number(p.net))}</td>
                <td className="p-3 text-right font-semibold">
                  {fmt(Number(p.net_payable ?? p.net))}
                  {p.contract_net_salary ? (
                    <div className="text-[10px] text-muted-foreground">
                      net garanti {fmt(Number(p.contract_net_salary))}
                    </div>
                  ) : null}
                </td>
                <td className="p-3 text-right text-muted-foreground">
                  {fmt(Number(p.total_cost))}
                </td>

                <td className="p-3 text-center">
                  <span
                    className={`text-xs px-2 py-0.5 rounded ${
                      p.status === "finalized"
                        ? "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300"
                        : "bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300"
                    }`}
                  >
                    {p.status}
                  </span>
                </td>
                <td className="p-3 text-right whitespace-nowrap">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      printPayslip(
                        p,
                        {
                          school_name: settings.school_name,
                          logo_url: settings.logo_url,
                          address: settings.address,
                          phone: settings.phone,
                          email: settings.email,
                          currency_symbol: settings.currency_symbol,
                          pdf_primary_color: settings.pdf_primary_color,
                        },
                        payslipTpl,
                      )
                    }
                  >
                    <Printer className="size-4 mr-1" /> PDF
                  </Button>
                  {p.status === "draft" && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="ml-1"
                      onClick={() => finalize(p.id)}
                    >
                      <CheckCircle2 className="size-4 mr-1" /> Finaliser
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="ghost"
                    className="ml-1"
                    title="Supprimer le bulletin"
                    aria-label="Supprimer le bulletin"
                    disabled={deletingId === p.id}
                    onClick={() => remove(p)}
                  >
                    <Trash2 className="size-4 text-destructive" />
                  </Button>
                </td>
              </tr>
            ))}
            {payslips.length === 0 && (
              <tr>
                <td colSpan={10} className="p-6 text-center text-muted-foreground">
                  Aucun bulletin pour cette période. Cliquez sur "Générer paie automatique".
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
