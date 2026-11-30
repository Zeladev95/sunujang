import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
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
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "sonner";
import { Plus, Check, Trash2 } from "lucide-react";
import { useSchoolId } from "@/lib/school";
import { useAppSettings } from "@/lib/app-settings";

export const Route = createFileRoute("/_app/hr/advances")({
  component: AdvancesPage,
});

type Form = {
  teacher_id: string;
  kind: "advance" | "loan";
  label: string;
  amount: number;
  monthly_installment: number;
  notes: string;
};

const emptyForm = (): Form => ({
  teacher_id: "",
  kind: "advance",
  label: "",
  amount: 0,
  monthly_installment: 0,
  notes: "",
});

function AdvancesPage() {
  const qc = useQueryClient();
  const schoolId = useSchoolId();
  const settings = useAppSettings();
  const sym = settings.currency_symbol || "FCFA";
  const [form, setForm] = useState<Form | null>(null);

  const fmt = (n: number) =>
    new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 }).format(Math.round(n)) + " " + sym;

  const { data: teachers = [] } = useQuery({
    queryKey: ["active-teachers-min"],
    queryFn: async () => {
      const { data } = await supabase
        .from("teachers")
        .select("id, full_name")
        .eq("is_active", true)
        .order("full_name");
      return data ?? [];
    },
  });

  const { data: rows = [] } = useQuery({
    queryKey: ["payroll-advances"],
    queryFn: async () => {
      const { data } = await supabase
        .from("payroll_advances")
        .select("*, teachers(full_name)")
        .order("created_at", { ascending: false });
      return data ?? [];
    },
  });

  const refresh = () => qc.invalidateQueries({ queryKey: ["payroll-advances"] });

  const save = async () => {
    if (!form?.teacher_id || form.amount <= 0) {
      toast.error("Sélectionnez un employé et un montant");
      return;
    }
    const { error } = await supabase.from("payroll_advances").insert({
      school_id: schoolId!,
      teacher_id: form.teacher_id,
      kind: form.kind,
      label: form.label || null,
      amount: form.amount,
      monthly_installment: form.monthly_installment || form.amount,
      remaining: form.amount,
      start_year: new Date().getFullYear(),
      start_month: new Date().getMonth() + 1,
      notes: form.notes || null,
    });
    if (error) toast.error(error.message);
    else {
      toast.success("Enregistré");
      setForm(null);
      refresh();
    }
  };

  const settle = async (id: string) => {
    const { error } = await supabase
      .from("payroll_advances")
      .update({ status: "settled", remaining: 0 })
      .eq("id", id);
    if (error) toast.error(error.message);
    else refresh();
  };

  const remove = async (id: string) => {
    const { error } = await supabase.from("payroll_advances").delete().eq("id", id);
    if (error) toast.error(error.message);
    else refresh();
  };

  return (
    <div>
      <PageHeader
        title="Avances & prêts"
        description="Les avances et remboursements de prêts sont distincts des cotisations : ils réduisent uniquement le net à payer, sans modifier le salaire brut. L'historique est conservé."
      />
      <div className="mb-3">
        <Button onClick={() => setForm(emptyForm())}>
          <Plus className="size-4 mr-1" /> Nouvelle avance / prêt
        </Button>
      </div>

      <div className="bg-card rounded-2xl border border-border overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-secondary/50">
            <tr>
              <th className="text-left p-3">Employé</th>
              <th className="text-left p-3">Type</th>
              <th className="text-left p-3">Libellé</th>
              <th className="text-right p-3">Montant</th>
              <th className="text-right p-3">Mensualité</th>
              <th className="text-right p-3">Reste dû</th>
              <th className="text-center p-3">Statut</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r: any) => (
              <tr key={r.id} className="border-t border-border">
                <td className="p-3 font-medium">{r.teachers?.full_name ?? "—"}</td>
                <td className="p-3">{r.kind === "loan" ? "Prêt" : "Avance"}</td>
                <td className="p-3 text-muted-foreground">{r.label ?? "—"}</td>
                <td className="p-3 text-right">{fmt(Number(r.amount))}</td>
                <td className="p-3 text-right">{fmt(Number(r.monthly_installment))}</td>
                <td className="p-3 text-right">{fmt(Number(r.remaining))}</td>
                <td className="p-3 text-center text-xs">{r.status}</td>
                <td className="p-3 text-right whitespace-nowrap">
                  {r.status === "active" && (
                    <Button size="sm" variant="ghost" onClick={() => settle(r.id)}>
                      <Check className="size-4 mr-1" /> Soldé
                    </Button>
                  )}
                  <Button size="sm" variant="ghost" onClick={() => remove(r.id)}>
                    <Trash2 className="size-4 text-destructive" />
                  </Button>
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={8} className="p-6 text-center text-muted-foreground">
                  Aucune avance ni prêt enregistré.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <Dialog open={!!form} onOpenChange={(o) => !o && setForm(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Nouvelle avance / prêt</DialogTitle>
          </DialogHeader>
          {form && (
            <div className="space-y-3">
              <div>
                <Label className="text-xs">Employé</Label>
                <Select
                  value={form.teacher_id}
                  onValueChange={(v) => setForm({ ...form, teacher_id: v })}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Sélectionner" />
                  </SelectTrigger>
                  <SelectContent>
                    {teachers.map((t: any) => (
                      <SelectItem key={t.id} value={t.id}>
                        {t.full_name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-xs">Type</Label>
                <Select
                  value={form.kind}
                  onValueChange={(v) => setForm({ ...form, kind: v as Form["kind"] })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="advance">Avance sur salaire</SelectItem>
                    <SelectItem value="loan">Prêt (remboursement échelonné)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-xs">Libellé</Label>
                <Input
                  value={form.label}
                  onChange={(e) => setForm({ ...form, label: e.target.value })}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label className="text-xs">Montant total</Label>
                  <Input
                    type="number"
                    value={form.amount}
                    onChange={(e) => setForm({ ...form, amount: Number(e.target.value) })}
                  />
                </div>
                <div>
                  <Label className="text-xs">Retenue mensuelle</Label>
                  <Input
                    type="number"
                    value={form.monthly_installment}
                    onChange={(e) =>
                      setForm({ ...form, monthly_installment: Number(e.target.value) })
                    }
                  />
                </div>
              </div>
              <div>
                <Label className="text-xs">Notes</Label>
                <Input
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                />
              </div>
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => setForm(null)}>
                  Annuler
                </Button>
                <Button onClick={save}>Enregistrer</Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
