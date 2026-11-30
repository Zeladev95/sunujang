import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "sonner";
import { Plus, Pencil, Trash2 } from "lucide-react";
import { useSchoolId } from "@/lib/school";
import { useConfirm } from "@/lib/confirm";
import {
  RULE_CATEGORY_LABELS,
  type Bracket,
  type PayrollRule,
  type RuleCategory,
} from "@/lib/payroll-engine";

type RuleRow = PayrollRule & {
  id: string;
  effective_from: string;
  effective_to: string | null;
  active: boolean;
};

const CALC_LABELS: Record<string, string> = {
  percent: "Taux (%)",
  fixed: "Montant fixe",
  bracket: "Tranches",
};

const BASE_LABELS: Record<string, string> = {
  gross: "Salaire brut",
  taxable: "Salaire imposable",
  contribution_base: "Base des cotisations",
  base_salary: "Salaire de base",
  fixed_base: "Montant saisi manuellement",
};

const emptyRule = (): Partial<RuleRow> => ({
  code: "",
  label: "",
  category: "employee_contribution",
  calc_type: "percent",
  base: "gross",
  rate: 0,
  fixed_amount: 0,
  brackets: null,
  ceiling: null,
  floor: null,
  exempt_amount: 0,
  fixed_base_amount: 0,
  cadre_only: false,
  cadre_extra_rate: 0,
  sort_order: 0,
  active: true,
  effective_from: new Date().toISOString().slice(0, 10),
  effective_to: null,
});

export function PayrollRulesManager() {
  const qc = useQueryClient();
  const schoolId = useSchoolId();
  const confirm = useConfirm();
  const [editing, setEditing] = useState<Partial<RuleRow> | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const { data: rules = [] } = useQuery({
    queryKey: ["payroll-rules", schoolId],
    enabled: !!schoolId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("payroll_rules")
        .select("*")
        .eq("school_id", schoolId!)
        .order("sort_order")
        .order("code");
      if (error) throw error;
      // Sécurité : dédoublonnage défensif si plusieurs versions identiques remontent.
      const seen = new Set<string>();
      return ((data ?? []) as unknown as RuleRow[]).filter((r) => {
        if (seen.has(r.id)) return false;
        seen.add(r.id);
        return true;
      });
    },
  });

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["payroll-rules"] });
    qc.invalidateQueries({ queryKey: ["payroll-rules-active"] });
  };

  const save = async () => {
    if (!editing) return;
    if (!editing.code || !editing.label) {
      toast.error("Code et libellé obligatoires");
      return;
    }
    const payload: any = {
      school_id: schoolId,
      code: editing.code,
      label: editing.label,
      category: editing.category,
      calc_type: editing.calc_type,
      base: editing.base,
      rate: Number(editing.rate ?? 0),
      fixed_amount: Number(editing.fixed_amount ?? 0),
      brackets: editing.calc_type === "bracket" ? (editing.brackets ?? []) : null,
      ceiling: editing.ceiling ? Number(editing.ceiling) : null,
      floor: editing.floor ? Number(editing.floor) : null,
      exempt_amount: Number(editing.exempt_amount ?? 0),
      fixed_base_amount: Number(editing.fixed_base_amount ?? 0),
      cadre_only: !!editing.cadre_only,
      cadre_extra_rate: Number(editing.cadre_extra_rate ?? 0),
      sort_order: Number(editing.sort_order ?? 0),
      active: editing.active !== false,
      effective_from: editing.effective_from,
      effective_to: editing.effective_to || null,
    };
    const { error } = editing.id
      ? await supabase.from("payroll_rules").update(payload).eq("id", editing.id)
      : await supabase.from("payroll_rules").insert(payload);
    if (error) toast.error(error.message);
    else {
      toast.success("Règle enregistrée");
      setEditing(null);
      refresh();
    }
  };

  /** Clôture la règle en cours et crée une nouvelle version : les anciens bulletins restent valides. */
  const newVersion = (r: RuleRow) => {
    setEditing({
      ...r,
      id: undefined,
      effective_from: new Date().toISOString().slice(0, 10),
      effective_to: null,
    });
  };

  const remove = async (r: RuleRow) => {
    const ok = await confirm({
      title: "Supprimer la règle",
      description: `La règle « ${r.label} » (${r.code}) sera supprimée définitivement.`,
      confirmLabel: "Supprimer",
      destructive: true,
    });
    if (!ok) return;
    setBusyId(r.id);
    try {
      const { data, error } = await supabase
        .from("payroll_rules")
        .delete()
        .eq("id", r.id)
        .select("id");
      if (error) throw error;
      if (!data || data.length === 0) {
        toast.error("Suppression refusée : cette règle n'appartient pas à votre établissement.");
        return;
      }
      toast.success("Règle supprimée");
      refresh();
    } catch (e: any) {
      toast.error(e?.message ?? "Suppression impossible");
    } finally {
      setBusyId(null);
    }
  };

  const toggleActive = async (r: RuleRow, active: boolean) => {
    setBusyId(r.id);
    try {
      const { data, error } = await supabase
        .from("payroll_rules")
        .update({ active })
        .eq("id", r.id)
        .select("id");
      if (error) throw error;
      if (!data || data.length === 0) {
        toast.error("Modification refusée : cette règle n'appartient pas à votre établissement.");
        return;
      }
      refresh();
    } catch (e: any) {
      toast.error(e?.message ?? "Modification impossible");
    } finally {
      setBusyId(null);
    }
  };

  const setBracket = (i: number, patch: Partial<Bracket>) => {
    setEditing((e) => {
      if (!e) return e;
      const list = [...((e.brackets as Bracket[] | null) ?? [])];
      list[i] = { ...list[i], ...patch };
      return { ...e, brackets: list };
    });
  };

  const groups = Object.keys(RULE_CATEGORY_LABELS) as RuleCategory[];

  return (
    <div className="bg-card rounded-2xl border border-border p-4">
      <div className="flex items-center justify-between mb-3">
        <div>
          <h3 className="font-semibold text-sm">Règles de paie</h3>
          <p className="text-xs text-muted-foreground">
            Cotisations salariales, cotisations patronales, impôts et retenues. Les taux ne sont pas
            codés dans l'application : chaque règle est versionnée par date d'entrée en vigueur, ce
            qui préserve les bulletins déjà générés.
          </p>
        </div>
        <Button size="sm" onClick={() => setEditing(emptyRule())}>
          <Plus className="size-4 mr-1" /> Nouvelle règle
        </Button>
      </div>

      {groups.map((g) => {
        const list = rules.filter((r) => r.category === g);
        if (list.length === 0) return null;
        return (
          <div key={g} className="mb-4">
            <div className="text-xs font-semibold uppercase text-muted-foreground mb-1">
              {RULE_CATEGORY_LABELS[g]}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-secondary/50">
                  <tr>
                    <th className="text-left p-2">Code</th>
                    <th className="text-left p-2">Libellé</th>
                    <th className="text-left p-2">Calcul</th>
                    <th className="text-left p-2">Base</th>
                    <th className="text-right p-2">Taux / Montant</th>
                    <th className="text-right p-2">Plafond</th>
                    <th className="text-left p-2">Validité</th>
                    <th className="text-center p-2">Actif</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {list.map((r) => (
                    <tr key={r.id} className="border-t border-border">
                      <td className="p-2 font-mono text-xs">{r.code}</td>
                      <td className="p-2">
                        {r.label}
                        {r.cadre_only && (
                          <span className="ml-1 text-[10px] text-muted-foreground">(cadres)</span>
                        )}
                      </td>
                      <td className="p-2">{CALC_LABELS[r.calc_type]}</td>
                      <td className="p-2">{BASE_LABELS[r.base]}</td>
                      <td className="p-2 text-right">
                        {r.calc_type === "percent"
                          ? `${r.rate} %${r.cadre_extra_rate ? ` (+${r.cadre_extra_rate} cadre)` : ""}`
                          : r.calc_type === "fixed"
                            ? new Intl.NumberFormat("fr-FR").format(r.fixed_amount)
                            : `${(r.brackets ?? []).length} tranche(s)`}
                      </td>
                      <td className="p-2 text-right">
                        {r.ceiling ? new Intl.NumberFormat("fr-FR").format(r.ceiling) : "—"}
                      </td>
                      <td className="p-2 text-xs text-muted-foreground">
                        {r.effective_from} → {r.effective_to ?? "…"}
                      </td>
                      <td className="p-2 text-center">
                        <Switch
                          checked={r.active}
                          disabled={busyId === r.id}
                          onCheckedChange={(v) => {
                            void toggleActive(r, v);
                          }}
                        />
                      </td>
                      <td className="p-2 text-right whitespace-nowrap">
                        <Button size="sm" variant="ghost" onClick={() => setEditing(r)}>
                          <Pencil className="size-4" />
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => newVersion(r)}>
                          + version
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={busyId === r.id}
                          onClick={() => {
                            void remove(r);
                          }}
                        >
                          <Trash2 className="size-4 text-destructive" />
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        );
      })}
      {rules.length === 0 && (
        <p className="text-sm text-muted-foreground">
          Aucune règle configurée. Ajoutez les cotisations et retenues applicables à votre
          établissement.
        </p>
      )}

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {editing?.id ? "Modifier la règle" : "Nouvelle règle de paie"}
            </DialogTitle>
          </DialogHeader>
          {editing && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              <div>
                <Label className="text-xs">Code</Label>
                <Input
                  value={editing.code ?? ""}
                  onChange={(e) => setEditing({ ...editing, code: e.target.value.toUpperCase() })}
                />
              </div>
              <div>
                <Label className="text-xs">Libellé</Label>
                <Input
                  value={editing.label ?? ""}
                  onChange={(e) => setEditing({ ...editing, label: e.target.value })}
                />
              </div>
              <div>
                <Label className="text-xs">Nature</Label>
                <Select
                  value={editing.category}
                  onValueChange={(v) => setEditing({ ...editing, category: v as RuleCategory })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {groups.map((g) => (
                      <SelectItem key={g} value={g}>
                        {RULE_CATEGORY_LABELS[g]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-xs">Mode de calcul</Label>
                <Select
                  value={editing.calc_type}
                  onValueChange={(v) => setEditing({ ...editing, calc_type: v as any })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(CALC_LABELS).map(([k, v]) => (
                      <SelectItem key={k} value={k}>
                        {v}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-xs">Base de calcul</Label>
                <Select
                  value={editing.base}
                  onValueChange={(v) => setEditing({ ...editing, base: v as any })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(BASE_LABELS).map(([k, v]) => (
                      <SelectItem key={k} value={k}>
                        {v}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {editing.base === "fixed_base" && (
                <div>
                  <Label className="text-xs">Montant de la base (saisi manuellement)</Label>
                  <Input
                    type="number"
                    value={editing.fixed_base_amount ?? 0}
                    onChange={(e) =>
                      setEditing({ ...editing, fixed_base_amount: Number(e.target.value) })
                    }
                  />
                </div>
              )}
              {editing.calc_type === "percent" && (
                <>
                  <div>
                    <Label className="text-xs">Taux (%)</Label>
                    <Input
                      type="number"
                      step="0.01"
                      value={editing.rate ?? 0}
                      onChange={(e) => setEditing({ ...editing, rate: Number(e.target.value) })}
                    />
                  </div>
                  <div>
                    <Label className="text-xs">Supplément cadre (%)</Label>
                    <Input
                      type="number"
                      step="0.01"
                      value={editing.cadre_extra_rate ?? 0}
                      onChange={(e) =>
                        setEditing({ ...editing, cadre_extra_rate: Number(e.target.value) })
                      }
                    />
                  </div>
                </>
              )}
              {editing.calc_type === "fixed" && (
                <div>
                  <Label className="text-xs">Montant fixe</Label>
                  <Input
                    type="number"
                    value={editing.fixed_amount ?? 0}
                    onChange={(e) =>
                      setEditing({ ...editing, fixed_amount: Number(e.target.value) })
                    }
                  />
                </div>
              )}
              <div>
                <Label className="text-xs">Plafond de base (0 = aucun)</Label>
                <Input
                  type="number"
                  value={editing.ceiling ?? 0}
                  onChange={(e) => setEditing({ ...editing, ceiling: Number(e.target.value) })}
                />
              </div>
              <div>
                <Label className="text-xs">Seuil de déclenchement (0 = aucun)</Label>
                <Input
                  type="number"
                  value={editing.floor ?? 0}
                  onChange={(e) => setEditing({ ...editing, floor: Number(e.target.value) })}
                />
              </div>
              <div>
                <Label className="text-xs">Abattement / exonération</Label>
                <Input
                  type="number"
                  value={editing.exempt_amount ?? 0}
                  onChange={(e) =>
                    setEditing({ ...editing, exempt_amount: Number(e.target.value) })
                  }
                />
              </div>
              <div>
                <Label className="text-xs">Ordre d'application</Label>
                <Input
                  type="number"
                  value={editing.sort_order ?? 0}
                  onChange={(e) => setEditing({ ...editing, sort_order: Number(e.target.value) })}
                />
              </div>
              <div>
                <Label className="text-xs">Entrée en vigueur</Label>
                <Input
                  type="date"
                  value={editing.effective_from ?? ""}
                  onChange={(e) => setEditing({ ...editing, effective_from: e.target.value })}
                />
              </div>
              <div>
                <Label className="text-xs">Fin de validité (optionnel)</Label>
                <Input
                  type="date"
                  value={editing.effective_to ?? ""}
                  onChange={(e) => setEditing({ ...editing, effective_to: e.target.value })}
                />
              </div>
              <div className="flex items-center gap-2">
                <Switch
                  checked={!!editing.cadre_only}
                  onCheckedChange={(v) => setEditing({ ...editing, cadre_only: v })}
                />
                <span className="text-xs">Applicable aux cadres uniquement</span>
              </div>
              <div className="flex items-center gap-2">
                <Switch
                  checked={editing.active !== false}
                  onCheckedChange={(v) => setEditing({ ...editing, active: v })}
                />
                <span className="text-xs">Règle active</span>
              </div>

              {editing.calc_type === "bracket" && (
                <div className="sm:col-span-2">
                  <Label className="text-xs">Tranches</Label>
                  <div className="space-y-2 mt-1">
                    {((editing.brackets as Bracket[] | null) ?? []).map((b, i) => (
                      <div key={i} className="flex items-center gap-2">
                        <Input
                          type="number"
                          placeholder="De"
                          value={b.from}
                          onChange={(e) => setBracket(i, { from: Number(e.target.value) })}
                        />
                        <Input
                          type="number"
                          placeholder="À (vide = illimité)"
                          value={b.to ?? ""}
                          onChange={(e) =>
                            setBracket(i, { to: e.target.value ? Number(e.target.value) : null })
                          }
                        />
                        <Input
                          type="number"
                          step="0.01"
                          placeholder="%"
                          value={b.rate}
                          onChange={(e) => setBracket(i, { rate: Number(e.target.value) })}
                        />
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() =>
                            setEditing({
                              ...editing,
                              brackets: ((editing.brackets as Bracket[] | null) ?? []).filter(
                                (_, j) => j !== i,
                              ),
                            })
                          }
                        >
                          <Trash2 className="size-4 text-destructive" />
                        </Button>
                      </div>
                    ))}
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        setEditing({
                          ...editing,
                          brackets: [
                            ...((editing.brackets as Bracket[] | null) ?? []),
                            { from: 0, to: null, rate: 0 },
                          ],
                        })
                      }
                    >
                      <Plus className="size-4 mr-1" /> Ajouter une tranche
                    </Button>
                  </div>
                </div>
              )}

              <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
                <Button variant="outline" onClick={() => setEditing(null)}>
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
