import { createFileRoute, Navigate } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/FormDialog";
import { useAuth } from "@/lib/auth";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Eye, Trash2 } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_app/audit")({
  component: AuditPage,
});

const AUDITED_TABLES = [
  "student_payments",
  "payment_installments",
  "payslips",
  "teacher_salaries",
  "meal_payments",
  "grades",
  "attendance_records",
  "council_sessions",
  "council_appreciations",
  "students",
  "classes",
  "subjects",
  "subject_level_coefficients",
  "rooms",
  "timetable_slots",
  "lesson_entries",
  "teacher_attendance",
  "teachers",
  "teacher_classes",
  "teacher_subjects",
  "teacher_class_subjects",
  "teacher_payroll_profile",
  "payroll_settings",
  "payslip_templates",
  "bulletin_templates",
  "holidays",
  "school_calendar",
  "promotion_batches",
  "promotion_moves",
  "user_roles",
  "profiles",
  "app_settings",
];

type AuditRow = {
  id: string;
  user_id: string | null;
  user_email: string | null;
  action: "INSERT" | "UPDATE" | "DELETE";
  table_name: string;
  record_id: string | null;
  old_data: unknown;
  new_data: unknown;
  created_at: string;
};

function AuditPage() {
  const { hasRole, loading, rolesLoading } = useAuth();
  const [table, setTable] = useState<string>("all");
  const [action, setAction] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState<AuditRow | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [clearing, setClearing] = useState(false);
  const queryClient = useQueryClient();

  const clearLogs = async () => {
    setClearing(true);
    try {
      const { data, error } = await supabase.rpc("clear_audit_logs" as never);
      if (error) throw error;
      toast.success(`Journal vidé — ${Number(data ?? 0)} entrée(s) supprimée(s).`);
      setConfirmClear(false);
      await queryClient.invalidateQueries({ queryKey: ["audit-logs"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erreur lors du vidage du journal.");
    } finally {
      setClearing(false);
    }
  };

  const { data: rows = [], isLoading } = useQuery({
    queryKey: ["audit-logs", table, action, search],
    enabled: hasRole("admin"),
    queryFn: async () => {
      let q = supabase
        .from("audit_logs" as never)
        .select("*")
        .order("created_at", { ascending: false })
        .limit(500);
      if (table !== "all") q = q.eq("table_name", table);
      if (action !== "all") q = q.eq("action", action);
      if (search.trim()) q = q.ilike("user_email", `%${search.trim()}%`);
      const { data } = await q;
      return (data ?? []) as unknown as AuditRow[];
    },
  });

  if (loading || rolesLoading) return <div className="text-muted-foreground">Chargement…</div>;
  if (!hasRole("admin")) return <Navigate to="/unauthorized" />;

  return (
    <div>
      <PageHeader
        title="Journal d'audit"
        description="Historique des modifications sensibles (qui, quoi, quand)."
        action={
          <Button variant="destructive" onClick={() => setConfirmClear(true)}>
            <Trash2 className="size-4 mr-2" />
            Vider le journal
          </Button>
        }
      />

      <div className="bg-card rounded-2xl border border-border p-4 mb-4 flex flex-wrap items-end gap-3">
        <div>
          <div className="text-xs text-muted-foreground mb-1">Table</div>
          <Select value={table} onValueChange={setTable}>
            <SelectTrigger className="w-56">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Toutes</SelectItem>
              {AUDITED_TABLES.map((t) => (
                <SelectItem key={t} value={t}>
                  {t}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <div className="text-xs text-muted-foreground mb-1">Action</div>
          <Select value={action} onValueChange={setAction}>
            <SelectTrigger className="w-36">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Toutes</SelectItem>
              <SelectItem value="INSERT">Création</SelectItem>
              <SelectItem value="UPDATE">Modification</SelectItem>
              <SelectItem value="DELETE">Suppression</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="flex-1 min-w-[200px]">
          <div className="text-xs text-muted-foreground mb-1">Email utilisateur</div>
          <Input
            placeholder="Rechercher…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      <div className="bg-card rounded-2xl border border-border overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-secondary/50">
            <tr>
              <th className="text-left p-3">Date</th>
              <th className="text-left p-3">Utilisateur</th>
              <th className="text-left p-3">Action</th>
              <th className="text-left p-3">Table</th>
              <th className="text-left p-3">ID enregistrement</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-t border-border">
                <td className="p-3 whitespace-nowrap text-xs font-mono">
                  {new Date(r.created_at).toLocaleString("fr-FR")}
                </td>
                <td className="p-3">
                  {r.user_email ?? <span className="text-muted-foreground">—</span>}
                </td>
                <td className="p-3">
                  <Badge
                    variant={
                      r.action === "DELETE"
                        ? "destructive"
                        : r.action === "INSERT"
                          ? "default"
                          : "secondary"
                    }
                  >
                    {r.action}
                  </Badge>
                </td>
                <td className="p-3 font-mono text-xs">{r.table_name}</td>
                <td className="p-3 font-mono text-xs text-muted-foreground">
                  {r.record_id ?? "—"}
                </td>
                <td className="p-3 text-right">
                  <Button size="sm" variant="ghost" onClick={() => setOpen(r)}>
                    <Eye className="size-4" />
                  </Button>
                </td>
              </tr>
            ))}
            {!isLoading && rows.length === 0 && (
              <tr>
                <td colSpan={6} className="p-6 text-center text-muted-foreground">
                  Aucune entrée.
                </td>
              </tr>
            )}
            {isLoading && (
              <tr>
                <td colSpan={6} className="p-6 text-center text-muted-foreground">
                  Chargement…
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <Dialog open={!!open} onOpenChange={(v) => !v && setOpen(null)}>
        <DialogContent className="max-w-3xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              Détails — {open?.action} sur {open?.table_name}
            </DialogTitle>
          </DialogHeader>
          {open && (
            <div className="space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="text-muted-foreground mb-1">Avant</div>
                  <pre className="bg-secondary/50 p-3 rounded overflow-auto max-h-96">
                    {JSON.stringify(open.old_data ?? null, null, 2)}
                  </pre>
                </div>
                <div>
                  <div className="text-muted-foreground mb-1">Après</div>
                  <pre className="bg-secondary/50 p-3 rounded overflow-auto max-h-96">
                    {JSON.stringify(open.new_data ?? null, null, 2)}
                  </pre>
                </div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={confirmClear} onOpenChange={setConfirmClear}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Vider le journal d'audit ?</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            Toutes les entrées du journal d'audit de votre établissement seront définitivement
            supprimées. Cette action est irréversible.
          </p>
          <div className="flex justify-end gap-2 mt-4">
            <Button variant="outline" onClick={() => setConfirmClear(false)} disabled={clearing}>
              Annuler
            </Button>
            <Button variant="destructive" onClick={clearLogs} disabled={clearing}>
              {clearing ? "Suppression…" : "Confirmer la suppression"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
