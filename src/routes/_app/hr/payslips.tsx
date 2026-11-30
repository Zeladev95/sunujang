import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/FormDialog";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAppSettings } from "@/lib/app-settings";
import { printPayslip, printPayslips, emailPayslip } from "@/lib/payslip-pdf";
import { usePayslipTemplate } from "@/lib/payslip-template";
import { useConfirm } from "@/lib/confirm";
import { toast } from "sonner";
import { Printer, Mail, Trash2 } from "lucide-react";
import { Pager } from "@/components/Pager";

export const Route = createFileRoute("/_app/hr/payslips")({
  component: PayslipsPage,
});

const MONTHS_LABEL = [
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

function PayslipsPage() {
  const [filterTeacher, setFilterTeacher] = useState<string>("all");
  const [filterYear, setFilterYear] = useState<string>("all");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const settings = useAppSettings();
  const { template: payslipTpl } = usePayslipTemplate();
  const qc = useQueryClient();
  const confirm = useConfirm();
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const remove = async (p: any) => {
    const ok = await confirm({
      title: "Supprimer le bulletin",
      description: `Le bulletin de ${p.teachers?.full_name ?? "cet enseignant"} pour ${MONTHS_LABEL[p.period_month - 1]} ${p.period_year} sera supprimé définitivement.`,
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
      qc.invalidateQueries({ queryKey: ["payslips-history"] });
      qc.invalidateQueries({ queryKey: ["payslips"] });
    } catch (e: any) {
      toast.error(e?.message ?? "Suppression impossible");
    } finally {
      setDeletingId(null);
    }
  };

  const { data: teachers = [] } = useQuery({
    queryKey: ["teachers-list-hr"],
    queryFn: async () =>
      ((await supabase.from("teachers").select("id, full_name").order("full_name")).data ?? []) as {
        id: string;
        full_name: string;
      }[],
  });

  const { data: payslips = [] } = useQuery({
    queryKey: ["payslips-history", filterTeacher, filterYear],
    queryFn: async () => {
      let q = supabase
        .from("payslips")
        .select(
          "*, teachers(full_name, matricule, monthly_salary, email, employment_status, category, subject, marital_status, id_number, dependents)",
        )
        .order("period_year", { ascending: false })
        .order("period_month", { ascending: false });
      if (filterTeacher !== "all") q = q.eq("teacher_id", filterTeacher);
      if (filterYear !== "all") q = q.eq("period_year", Number(filterYear));
      const { data } = await q;
      return data ?? [];
    },
  });

  const totalPages = Math.max(1, Math.ceil(payslips.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pageItems = payslips.slice((safePage - 1) * pageSize, safePage * pageSize);

  const fmt = (n: number) =>
    new Intl.NumberFormat("fr-FR").format(n) + " " + (settings.currency_symbol || "€");

  const brand = {
    school_name: settings.school_name,
    logo_url: settings.logo_url,
    address: settings.address,
    phone: settings.phone,
    email: settings.email,
    currency_symbol: settings.currency_symbol,
    pdf_primary_color: settings.pdf_primary_color,
  };

  return (
    <div>
      <PageHeader
        title="Bulletins de paie"
        description="Historique de tous les bulletins générés."
      />

      <div className="bg-card rounded-2xl border border-border p-4 mb-4 flex items-end gap-3 flex-wrap">
        <div>
          <div className="text-xs text-muted-foreground mb-1">Enseignant</div>
          <Select
            value={filterTeacher}
            onValueChange={(v) => {
              setFilterTeacher(v);
              setPage(1);
            }}
          >
            <SelectTrigger className="w-64">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Tous</SelectItem>
              {teachers.map((t) => (
                <SelectItem key={t.id} value={t.id}>
                  {t.full_name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <div className="text-xs text-muted-foreground mb-1">Année</div>
          <Select
            value={filterYear}
            onValueChange={(v) => {
              setFilterYear(v);
              setPage(1);
            }}
          >
            <SelectTrigger className="w-32">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Toutes</SelectItem>
              {[2024, 2025, 2026].map((y) => (
                <SelectItem key={y} value={String(y)}>
                  {y}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="ml-auto">
          <Button
            variant="default"
            disabled={payslips.length === 0}
            onClick={() => printPayslips(payslips as any[], brand, payslipTpl)}
            title="Imprimer tous les bulletins affichés par les filtres"
          >
            <Printer className="size-4 mr-1" /> Tout imprimer ({payslips.length})
          </Button>
        </div>
      </div>

      <div className="bg-card rounded-2xl border border-border overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-secondary/50">
            <tr>
              <th className="text-left p-3">Période</th>
              <th className="text-left p-3">Enseignant</th>
              <th className="p-3">Brut</th>
              <th className="p-3">Net</th>
              <th className="p-3">Statut</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {pageItems.map((p: any) => (
              <tr key={p.id} className="border-t border-border">
                <td className="p-3 font-mono text-xs">
                  {MONTHS_LABEL[p.period_month - 1]} {p.period_year}
                </td>
                <td className="p-3">{p.teachers?.full_name ?? "—"}</td>
                <td className="p-3 text-right">{fmt(Number(p.gross))}</td>
                <td className="p-3 text-right font-semibold">{fmt(Number(p.net))}</td>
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
                    onClick={() => printPayslip(p, brand, payslipTpl)}
                  >
                    <Printer className="size-4 mr-1" /> PDF
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="ml-1"
                    onClick={() => emailPayslip(p, brand, payslipTpl)}
                    disabled={!p.teachers?.email}
                    title={p.teachers?.email ?? "Aucun email"}
                  >
                    <Mail className="size-4" />
                  </Button>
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
                <td colSpan={6} className="p-6 text-center text-muted-foreground">
                  Aucun bulletin.
                </td>
              </tr>
            )}
          </tbody>
        </table>
        {payslips.length > 0 && (
          <Pager
            page={safePage}
            pageSize={pageSize}
            total={payslips.length}
            onPageChange={setPage}
            onPageSizeChange={(n) => {
              setPageSize(n);
              setPage(1);
            }}
          />
        )}
      </div>
    </div>
  );
}
