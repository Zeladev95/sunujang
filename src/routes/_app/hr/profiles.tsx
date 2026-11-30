import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/FormDialog";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { useState, useEffect, useMemo } from "react";
import {
  Save,
  Calculator,
  Info,
  Pencil,
  Plus,
  Trash2,
  ListPlus,
  SlidersHorizontal,
} from "lucide-react";
import { useAppSettings } from "@/lib/app-settings";
import { useSchoolId } from "@/lib/school";
import {
  computePayroll,
  solveBaseForNet,
  rulesFromLegacySettings,
  REMUNERATION_TYPE_LABELS,
  EARNING_CATEGORY_LABELS,
  EARNING_PRESETS,
  earningsFromItems,
  type PayrollRule,
  type EarningItem,
  type EarningItemRow,
} from "@/lib/payroll-engine";

export const Route = createFileRoute("/_app/hr/profiles")({
  component: ProfilesPage,
});

type RemType = "gross" | "net" | "base";

type Row = {
  id: string;
  full_name: string;
  matricule: string | null;
  monthly_salary: number;
  is_cadre: boolean;
  bonus_default: number;
  remuneration_type: RemType;
  contract_amount: number;
  allowances_default: number;
  overtime_default: number;
};

function ProfilesPage() {
  const qc = useQueryClient();
  const schoolId = useSchoolId();
  const settings = useAppSettings();
  const sym = settings.currency_symbol || "FCFA";

  const [rows, setRows] = useState<Row[]>([]);
  const [dirty, setDirty] = useState<Set<string>>(new Set());
  const [detail, setDetail] = useState<Row | null>(null);
  const [editTeacher, setEditTeacher] = useState<Row | null>(null);
  const [editForm, setEditForm] = useState({
    full_name: "",
    matricule: "",
    monthly_salary: 0,
    remuneration_type: "base" as RemType,
    contract_amount: 0,
  });
  const [editBusy, setEditBusy] = useState(false);
  const [gainsTeacher, setGainsTeacher] = useState<Row | null>(null);
  const [gainsList, setGainsList] = useState<EarningItemRow[]>([]);
  const [gainsBusy, setGainsBusy] = useState(false);
  const [rulesTeacher, setRulesTeacher] = useState<Row | null>(null);
  const [activeCodes, setActiveCodes] = useState<Set<string>>(new Set());
  const [rulesBusy, setRulesBusy] = useState(false);

  const { data } = useQuery({
    queryKey: ["hr-profiles"],
    queryFn: async () => {
      const { data: teachers } = await supabase
        .from("teachers")
        .select("id, full_name, matricule, monthly_salary")
        .eq("is_active", true)
        .order("full_name");
      const { data: profiles } = await supabase
        .from("teacher_payroll_profile")
        .select(
          "teacher_id, is_cadre, bonus_default, remuneration_type, contract_amount, allowances_default, overtime_default",
        );
      const profMap = new Map((profiles ?? []).map((p: any) => [p.teacher_id, p]));
      return (teachers ?? []).map((t: any) => {
        const p = profMap.get(t.id) as any;
        const salary = Number(t.monthly_salary ?? 0);
        return {
          id: t.id,
          full_name: t.full_name,
          matricule: t.matricule,
          monthly_salary: salary,
          is_cadre: p?.is_cadre ?? false,
          bonus_default: Number(p?.bonus_default ?? 0),
          remuneration_type: (p?.remuneration_type ?? "base") as RemType,
          contract_amount: Number(p?.contract_amount ?? 0) || salary,
          allowances_default: Number(p?.allowances_default ?? 0),
          overtime_default: Number(p?.overtime_default ?? 0),
        } as Row;
      });
    },
  });

  const { data: rules = [] } = useQuery({
    queryKey: ["payroll-rules-active", schoolId],
    enabled: !!schoolId,
    queryFn: async () => {
      const today = new Date().toISOString().slice(0, 10);
      const { data: rows } = await supabase
        .from("payroll_rules")
        .select("*")
        .eq("school_id", schoolId!)
        .eq("active", true)
        .lte("effective_from", today);
      if ((rows ?? []).length > 0) {
        return (rows as any[])
          .filter((r) => !r.effective_to || r.effective_to >= today)
          .map((r) => ({
            ...r,
            rate: Number(r.rate ?? 0),
            fixed_amount: Number(r.fixed_amount ?? 0),
            ceiling: r.ceiling == null ? null : Number(r.ceiling),
            floor: r.floor == null ? null : Number(r.floor),
            exempt_amount: Number(r.exempt_amount ?? 0),
            cadre_extra_rate: Number(r.cadre_extra_rate ?? 0),
          })) as PayrollRule[];
      }
      const { data: legacy } = await supabase
        .from("payroll_settings")
        .select("*")
        .eq("school_id", schoolId!)
        .maybeSingle();
      return legacy ? rulesFromLegacySettings(legacy as any) : [];
    },
  });

  // Rubriques de gains (primes, indemnités, heures supp., sursalaire…) par enseignant.
  const { data: itemRows = [] } = useQuery({
    queryKey: ["payroll-earning-items", schoolId],
    enabled: !!schoolId,
    queryFn: async () => {
      const { data: rows } = await supabase
        .from("payroll_earning_items")
        .select("*")
        .eq("school_id", schoolId!)
        .order("sort_order");
      return (rows ?? []).map((i: any) => ({ ...i, amount: Number(i.amount ?? 0) }));
    },
  });

  // Règles de paie désactivées enseignant par enseignant (retenues non applicables).
  const { data: exclusionRows = [] } = useQuery({
    queryKey: ["payroll-rule-exclusions", schoolId],
    enabled: !!schoolId,
    queryFn: async () => {
      const { data: rows } = await supabase
        .from("teacher_payroll_rule_exclusions")
        .select("teacher_id, rule_code")
        .eq("school_id", schoolId!);
      return (rows ?? []) as { teacher_id: string; rule_code: string }[];
    },
  });

  const excludedByTeacher = useMemo(() => {
    const m = new Map<string, Set<string>>();
    for (const e of exclusionRows) {
      const s = m.get(e.teacher_id) ?? new Set<string>();
      s.add(e.rule_code);
      m.set(e.teacher_id, s);
    }
    return m;
  }, [exclusionRows]);

  const rulesFor = (teacherId: string) => {
    const excluded = excludedByTeacher.get(teacherId);
    return excluded ? rules.filter((r) => !excluded.has(r.code)) : rules;
  };

  const itemsByTeacher = useMemo(() => {
    const m = new Map<string, EarningItemRow[]>();
    for (const i of itemRows as any[]) {
      const arr = m.get(i.teacher_id) ?? [];
      arr.push(i as EarningItemRow);
      m.set(i.teacher_id, arr);
    }
    return m;
  }, [itemRows]);

  useEffect(() => {
    if (data) setRows(data);
  }, [data]);

  const fmt = (n: number) =>
    new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 }).format(Math.round(n)) + " " + sym;

  const simulate = (r: Row) => {
    // Toutes les rubriques configurées entrent dans le total des gains :
    // elles augmentent donc le net à payer, en ne subissant que les
    // cotisations auxquelles elles sont explicitement soumises.
    const items = itemsByTeacher.get(r.id) ?? [];
    const teacherRules = rulesFor(r.id);
    const others: EarningItem[] = earningsFromItems(items.filter((i) => i.code !== "BASE"));
    const otherSum = others.reduce((s, e) => s + e.amount, 0);
    let base: number;
    if (r.remuneration_type === "net") {
      base = solveBaseForNet(r.contract_amount, {
        rules: teacherRules,
        isCadre: r.is_cadre,
        otherEarnings: others,
      }).base_salary;
    } else if (r.remuneration_type === "gross") {
      base = Math.max(0, r.contract_amount - otherSum);
    } else {
      base = r.contract_amount;
    }
    const result = computePayroll({
      earnings: [
        {
          code: "BASE",
          label: "Salaire de base",
          category: "base_salary",
          amount: base,
          taxable: true,
          contributable: true,
        },
        ...others,
      ],
      rules: teacherRules,
      isCadre: r.is_cadre,
    });
    return { base, result, items, otherSum };
  };

  const sims = useMemo(() => {
    const m = new Map<string, ReturnType<typeof simulate>>();
    for (const r of rows) m.set(r.id, simulate(r));
    return m;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, rules, itemsByTeacher, excludedByTeacher]);

  const update = (id: string, patch: Partial<Row>) => {
    setRows((rs) => rs.map((r) => (r.id === id ? { ...r, ...patch } : r)));
    setDirty((d) => new Set(d).add(id));
    setDetail((d) => (d && d.id === id ? { ...d, ...patch } : d));
  };

  const saveAll = async () => {
    const toSave = rows.filter((r) => dirty.has(r.id));
    if (toSave.length === 0) return;
    const payload = toSave.map((r) => ({
      teacher_id: r.id,
      is_cadre: r.is_cadre,
      bonus_default: r.bonus_default,
      remuneration_type: r.remuneration_type,
      contract_amount: r.contract_amount,
      allowances_default: r.allowances_default,
      overtime_default: r.overtime_default,
      updated_at: new Date().toISOString(),
    }));
    const { error } = await supabase
      .from("teacher_payroll_profile")
      .upsert(payload, { onConflict: "teacher_id" });
    if (error) {
      toast.error(error.message);
      return;
    }
    // Le salaire de base de référence reste sur la fiche enseignant pour le type "base".
    toast.success(`${toSave.length} contrat(s) enregistré(s)`);
    setDirty(new Set());
    qc.invalidateQueries({ queryKey: ["hr-profiles"] });
  };

  const openEdit = (r: Row) => {
    setEditForm({
      full_name: r.full_name,
      matricule: r.matricule ?? "",
      monthly_salary: r.monthly_salary,
      remuneration_type: r.remuneration_type,
      contract_amount: r.contract_amount,
    });
    setEditTeacher(r);
  };

  const saveTeacher = async () => {
    if (!editTeacher) return;
    if (!editForm.full_name.trim()) {
      toast.error("Le nom complet est requis");
      return;
    }
    setEditBusy(true);
    const { error } = await supabase
      .from("teachers")
      .update({
        full_name: editForm.full_name.trim(),
        matricule: editForm.matricule.trim() || null,
        monthly_salary: Number(editForm.monthly_salary) || 0,
      })
      .eq("id", editTeacher.id);
    if (!error) {
      const { error: pErr } = await supabase.from("teacher_payroll_profile").upsert(
        {
          teacher_id: editTeacher.id,
          remuneration_type: editForm.remuneration_type,
          contract_amount: Number(editForm.contract_amount) || 0,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "teacher_id" },
      );
      if (pErr) {
        setEditBusy(false);
        toast.error(pErr.message);
        return;
      }
    }
    setEditBusy(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Informations de l'enseignant mises à jour");
    setEditTeacher(null);
    qc.invalidateQueries({ queryKey: ["hr-profiles"] });
    qc.invalidateQueries({ queryKey: ["teachers"] });
  };

  const openGains = (r: Row) => {
    const existing = (itemsByTeacher.get(r.id) ?? []).filter((i) => i.code !== "BASE");
    setGainsList(existing.map((i) => ({ ...i })));
    setGainsTeacher(r);
  };

  const addGain = (preset?: (typeof EARNING_PRESETS)[number]) => {
    setGainsList((l) => [
      ...l,
      {
        id: globalThis.crypto.randomUUID(),
        code: preset?.code ?? "",
        label: preset?.label ?? "Nouvelle prime",
        category: preset?.category ?? "bonus",
        amount: 0,
        taxable: preset?.taxable ?? true,
        contributable: preset?.contributable ?? true,
        active: true,
        sort_order: preset?.sort_order ?? (l.length + 1) * 10,
      },
    ]);
  };

  const patchGain = (idx: number, patch: Partial<EarningItemRow>) =>
    setGainsList((l) => l.map((i, k) => (k === idx ? { ...i, ...patch } : i)));

  const removeGain = (idx: number) => setGainsList((l) => l.filter((_, k) => k !== idx));

  const gainsPreview = useMemo(() => {
    if (!gainsTeacher) return null;
    const teacherRules = rulesFor(gainsTeacher.id);
    const others = earningsFromItems(gainsList);
    const otherSum = others.reduce((s, e) => s + e.amount, 0);
    let base: number;
    if (gainsTeacher.remuneration_type === "net") {
      base = solveBaseForNet(gainsTeacher.contract_amount, {
        rules: teacherRules,
        isCadre: gainsTeacher.is_cadre,
        otherEarnings: others,
      }).base_salary;
    } else if (gainsTeacher.remuneration_type === "gross") {
      base = Math.max(0, gainsTeacher.contract_amount - otherSum);
    } else {
      base = gainsTeacher.contract_amount;
    }
    return computePayroll({
      earnings: [
        {
          code: "BASE",
          label: "Salaire de base",
          category: "base_salary",
          amount: base,
          taxable: true,
          contributable: true,
        },
        ...others,
      ],
      rules: teacherRules,
      isCadre: gainsTeacher.is_cadre,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gainsTeacher, gainsList, rules, excludedByTeacher]);

  const saveGains = async () => {
    if (!gainsTeacher || !schoolId) return;
    setGainsBusy(true);
    const keptIds = gainsList.map((i) => i.id).filter(Boolean) as string[];
    const previous = (itemsByTeacher.get(gainsTeacher.id) ?? []).filter(
      (i) => i.code !== "BASE" && i.id && !keptIds.includes(i.id),
    );
    if (previous.length > 0) {
      const { error } = await supabase
        .from("payroll_earning_items")
        .delete()
        .in(
          "id",
          previous.map((i) => i.id as string),
        );
      if (error) {
        setGainsBusy(false);
        toast.error(error.message);
        return;
      }
    }
    if (gainsList.length > 0) {
      if (gainsList.some((i) => !i.code.trim())) {
        setGainsBusy(false);
        toast.error("Chaque prime doit avoir un code (ex. SURSAL, HS).");
        return;
      }
      const payload = gainsList.map((i, k) => ({
        // Always send a UUID. In a mixed upsert, PostgREST includes the `id`
        // column for every row and turns a missing value into NULL.
        id: i.id?.trim() || globalThis.crypto.randomUUID(),
        school_id: schoolId,
        teacher_id: gainsTeacher.id,
        code: i.code,
        label: i.label,
        category: i.category,
        amount: Number(i.amount) || 0,
        base_amount: i.base_amount == null ? null : Number(i.base_amount),
        quantity: i.quantity || null,
        taxable: i.taxable,
        contributable: i.contributable,
        active: i.active,
        sort_order: i.sort_order ?? (k + 1) * 10,
        updated_at: new Date().toISOString(),
      }));
      const { error } = await supabase.from("payroll_earning_items").upsert(payload);
      if (error) {
        setGainsBusy(false);
        toast.error(error.message);
        return;
      }
    }
    setGainsBusy(false);
    toast.success("Gains et primes enregistrés");
    setGainsTeacher(null);
    qc.invalidateQueries({ queryKey: ["payroll-earning-items"] });
  };

  const openRules = (r: Row) => {
    const excluded = excludedByTeacher.get(r.id) ?? new Set<string>();
    setActiveCodes(new Set(rules.filter((x) => !excluded.has(x.code)).map((x) => x.code)));
    setRulesTeacher(r);
  };

  const toggleRule = (code: string, on: boolean) =>
    setActiveCodes((s) => {
      const next = new Set(s);
      if (on) next.add(code);
      else next.delete(code);
      return next;
    });

  const saveRules = async () => {
    if (!rulesTeacher || !schoolId) return;
    setRulesBusy(true);
    const { error: delErr } = await supabase
      .from("teacher_payroll_rule_exclusions")
      .delete()
      .eq("teacher_id", rulesTeacher.id);
    if (delErr) {
      setRulesBusy(false);
      toast.error(delErr.message);
      return;
    }
    const excluded = rules.filter((r) => !activeCodes.has(r.code));
    if (excluded.length > 0) {
      const { error } = await supabase.from("teacher_payroll_rule_exclusions").insert(
        excluded.map((r) => ({
          school_id: schoolId,
          teacher_id: rulesTeacher.id,
          rule_code: r.code,
        })),
      );
      if (error) {
        setRulesBusy(false);
        toast.error(error.message);
        return;
      }
    }
    setRulesBusy(false);
    toast.success("Règles applicables enregistrées");
    setRulesTeacher(null);
    qc.invalidateQueries({ queryKey: ["payroll-rule-exclusions"] });
  };

  const detailSim = detail ? sims.get(detail.id) : null;

  return (
    <div>
      <PageHeader
        title="Contrats & rémunération"
        description="Type de rémunération (brut, net garanti ou salaire de base), primes, indemnités et heures supplémentaires. Le brut nécessaire pour un net négocié est calculé automatiquement à partir des règles de paie configurées."
      />
      <div className="mb-3 flex items-center gap-3">
        <Button onClick={saveAll} disabled={dirty.size === 0}>
          <Save className="size-4 mr-1" /> Enregistrer ({dirty.size})
        </Button>
        {rules.length === 0 && (
          <span className="text-xs text-amber-600 flex items-center gap-1">
            <Info className="size-3.5" /> Aucune règle de paie active : configurez-les dans
            Paramètres de paie.
          </span>
        )}
      </div>
      <div className="bg-card rounded-2xl border border-border overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-secondary/50">
            <tr>
              <th className="text-left p-3">Enseignant</th>
              <th className="text-left p-3">Type de rémunération</th>
              <th className="text-right p-3">Montant contractuel</th>
              <th className="text-right p-3">Gains & primes</th>
              <th className="text-right p-3">Règles applicables</th>
              <th className="text-center p-3">Cadre</th>
              <th className="text-right p-3">Total des gains</th>
              <th className="text-right p-3">Net à payer estimé</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const sim = sims.get(r.id);
              return (
                <tr key={r.id} className="border-t border-border">
                  <td className="p-3 font-medium">
                    {r.full_name}
                    {r.matricule && (
                      <span className="ml-2 text-xs text-muted-foreground font-mono">
                        #{r.matricule}
                      </span>
                    )}
                  </td>
                  <td className="p-3">
                    <Select
                      value={r.remuneration_type}
                      onValueChange={(v) => update(r.id, { remuneration_type: v as RemType })}
                    >
                      <SelectTrigger className="w-40">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {(["base", "gross", "net"] as RemType[]).map((t) => (
                          <SelectItem key={t} value={t}>
                            {REMUNERATION_TYPE_LABELS[t]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </td>
                  <td className="p-3">
                    <Input
                      type="number"
                      className="w-36 ml-auto text-right"
                      value={r.contract_amount}
                      onChange={(e) => update(r.id, { contract_amount: Number(e.target.value) })}
                    />
                  </td>
                  <td className="p-3 text-right">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => openGains(r)}
                      title="Configurer les primes et autres gains"
                    >
                      <ListPlus className="size-4 mr-1" />
                      {fmt(sim?.otherSum ?? 0)}
                      <span className="ml-1 text-xs text-muted-foreground">
                        ({(itemsByTeacher.get(r.id) ?? []).filter((i) => i.active).length})
                      </span>
                    </Button>
                  </td>
                  <td className="p-3 text-right">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => openRules(r)}
                      title="Choisir les retenues et cotisations applicables à cet enseignant"
                    >
                      <SlidersHorizontal className="size-4 mr-1" />
                      {rulesFor(r.id).length}/{rules.length}
                    </Button>
                  </td>
                  <td className="p-3 text-center">
                    <Switch
                      checked={r.is_cadre}
                      onCheckedChange={(v) => update(r.id, { is_cadre: v })}
                    />
                  </td>
                  <td className="p-3 text-right font-medium">
                    {sim ? fmt(sim.result.total_gains) : "—"}
                  </td>
                  <td className="p-3 text-right font-semibold">
                    {sim ? fmt(sim.result.net_payable) : "—"}
                    {r.remuneration_type === "net" && sim && (
                      <div className="text-[10px] text-muted-foreground">net garanti</div>
                    )}
                  </td>
                  <td className="p-3 text-right">
                    <div className="flex justify-end gap-1">
                      <Button
                        size="sm"
                        variant="ghost"
                        title="Modifier les informations de l'enseignant"
                        onClick={() => openEdit(r)}
                      >
                        <Pencil className="size-4" />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        title="Simulation de paie"
                        onClick={() => setDetail(r)}
                      >
                        <Calculator className="size-4" />
                      </Button>
                    </div>
                  </td>
                </tr>
              );
            })}
            {rows.length === 0 && (
              <tr>
                <td colSpan={9} className="p-6 text-center text-muted-foreground">
                  Aucun enseignant actif.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <Dialog open={!!detail} onOpenChange={(o) => !o && setDetail(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Simulation — {detail?.full_name}</DialogTitle>
          </DialogHeader>
          {detail && detailSim && (
            <div className="space-y-3 text-sm">
              <div className="rounded-xl border border-border p-3 space-y-1">
                <div className="text-xs uppercase text-muted-foreground font-semibold">
                  Rémunération
                </div>
                {detail.remuneration_type === "net" && (
                  <div className="flex justify-between text-primary font-semibold">
                    <span>Net mensuel garanti</span>
                    <span>{fmt(detail.contract_amount)}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span>Salaire de base {detail.remuneration_type === "net" ? "calculé" : ""}</span>
                  <span>{fmt(detailSim.base)}</span>
                </div>
                {detailSim.result.lines
                  .filter((l) => l.kind === "earning" && l.code !== "BASE")
                  .map((l) => (
                    <div key={l.code} className="flex justify-between">
                      <span>
                        {l.label}
                        {l.quantity ? ` — ${l.quantity}` : ""}
                      </span>
                      <span>{fmt(l.amount)}</span>
                    </div>
                  ))}
                <div className="flex justify-between font-semibold border-t border-border pt-1">
                  <span>Total des gains</span>
                  <span>{fmt(detailSim.result.total_gains)}</span>
                </div>
                <div className="flex justify-between text-xs text-muted-foreground">
                  <span>Brut non imposable</span>
                  <span>{fmt(detailSim.result.non_taxable_gross)}</span>
                </div>
                <div className="flex justify-between text-xs text-muted-foreground">
                  <span>Brut fiscal</span>
                  <span>{fmt(detailSim.result.taxable_gross)}</span>
                </div>
                <div className="flex justify-between text-xs text-muted-foreground">
                  <span>Base des cotisations</span>
                  <span>{fmt(detailSim.result.contribution_base)}</span>
                </div>
              </div>

              <div className="rounded-xl border border-border p-3 space-y-1">
                <div className="text-xs uppercase text-muted-foreground font-semibold">
                  Retenues salariales
                </div>
                {detailSim.result.lines
                  .filter((l) => l.kind === "deduction")
                  .map((l) => (
                    <div key={l.code} className="flex justify-between text-destructive">
                      <span>
                        {l.label}
                        {l.rate ? ` (${l.rate}%)` : ""}
                      </span>
                      <span>− {fmt(l.amount)}</span>
                    </div>
                  ))}
                {detailSim.result.total_deductions === 0 && (
                  <div className="text-muted-foreground text-xs">Aucune retenue applicable.</div>
                )}
                <div className="flex justify-between font-semibold border-t border-border pt-1">
                  <span>Total retenues</span>
                  <span>− {fmt(detailSim.result.total_deductions)}</span>
                </div>
              </div>

              <div className="rounded-xl bg-secondary/50 p-3 space-y-1">
                <div className="flex justify-between font-bold text-base">
                  <span>Net à payer</span>
                  <span>{fmt(detailSim.result.net_payable)}</span>
                </div>
                <div className="flex justify-between text-xs text-muted-foreground">
                  <span>Cotisations patronales</span>
                  <span>{fmt(detailSim.result.employer_charges)}</span>
                </div>
                <div className="flex justify-between text-xs text-muted-foreground">
                  <span>Coût total employeur</span>
                  <span>{fmt(detailSim.result.total_cost)}</span>
                </div>
              </div>
              {detail.remuneration_type === "net" && (
                <p className="text-xs text-muted-foreground">
                  Le net garanti de {fmt(detail.contract_amount)} est atteint par calcul inverse ;
                  les avances, prêts et retenues d'absence s'appliquent ensuite sur le bulletin.
                </p>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={!!gainsTeacher} onOpenChange={(o) => !o && setGainsTeacher(null)}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>Gains & primes — {gainsTeacher?.full_name}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <Select onValueChange={(v) => addGain(EARNING_PRESETS.find((x) => x.code === v))}>
                <SelectTrigger className="w-64">
                  <SelectValue placeholder="Ajouter une rubrique type…" />
                </SelectTrigger>
                <SelectContent>
                  {EARNING_PRESETS.map((pr) => (
                    <SelectItem key={pr.code} value={pr.code}>
                      {pr.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button variant="outline" size="sm" onClick={() => addGain()}>
                <Plus className="size-4 mr-1" /> Prime personnalisée
              </Button>
            </div>

            <div className="overflow-x-auto rounded-xl border border-border">
              <table className="w-full text-sm">
                <thead className="bg-secondary/50">
                  <tr>
                    <th className="text-left p-2">Code</th>
                    <th className="text-left p-2">Libellé</th>
                    <th className="text-left p-2">Type</th>
                    <th className="text-right p-2">Base</th>
                    <th className="text-center p-2">Quantité</th>
                    <th className="text-right p-2">Montant</th>
                    <th className="text-center p-2">Imposable</th>
                    <th className="text-center p-2">Cotisations</th>
                    <th className="text-center p-2">Actif</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {gainsList.map((i, idx) => (
                    <tr key={i.id ?? i.code} className="border-t border-border">
                      <td className="p-2">
                        <Input
                          className="w-28 font-mono"
                          placeholder="ex. SURSAL"
                          value={i.code}
                          onChange={(e) =>
                            patchGain(idx, { code: e.target.value.toUpperCase().trim() })
                          }
                        />
                      </td>
                      <td className="p-2">
                        <Input
                          value={i.label}
                          onChange={(e) => patchGain(idx, { label: e.target.value })}
                        />
                      </td>
                      <td className="p-2">
                        <Select
                          value={i.category}
                          onValueChange={(v) => patchGain(idx, { category: v })}
                        >
                          <SelectTrigger className="w-44">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {Object.entries(EARNING_CATEGORY_LABELS)
                              .filter(([k]) => k !== "base_salary")
                              .map(([k, lbl]) => (
                                <SelectItem key={k} value={k}>
                                  {lbl}
                                </SelectItem>
                              ))}
                          </SelectContent>
                        </Select>
                      </td>
                      <td className="p-2">
                        <Input
                          type="number"
                          className="w-28 text-right"
                          placeholder="—"
                          value={i.base_amount ?? ""}
                          onChange={(e) =>
                            patchGain(idx, {
                              base_amount: e.target.value === "" ? null : Number(e.target.value),
                            })
                          }
                        />
                      </td>
                      <td className="p-2">
                        <Input
                          className="w-24 text-center"
                          placeholder="ex. 10 h"
                          value={i.quantity ?? ""}
                          onChange={(e) => patchGain(idx, { quantity: e.target.value || null })}
                        />
                      </td>
                      <td className="p-2">
                        <Input
                          type="number"
                          className="w-32 text-right"
                          value={i.amount}
                          onChange={(e) => patchGain(idx, { amount: Number(e.target.value) })}
                        />
                      </td>
                      <td className="p-2 text-center">
                        <Switch
                          checked={i.taxable}
                          onCheckedChange={(v) => patchGain(idx, { taxable: v })}
                        />
                      </td>
                      <td className="p-2 text-center">
                        <Switch
                          checked={i.contributable}
                          onCheckedChange={(v) => patchGain(idx, { contributable: v })}
                        />
                      </td>
                      <td className="p-2 text-center">
                        <Switch
                          checked={i.active}
                          onCheckedChange={(v) => patchGain(idx, { active: v })}
                        />
                      </td>
                      <td className="p-2 text-right">
                        <Button size="sm" variant="ghost" onClick={() => removeGain(idx)}>
                          <Trash2 className="size-4 text-destructive" />
                        </Button>
                      </td>
                    </tr>
                  ))}
                  {gainsList.length === 0 && (
                    <tr>
                      <td colSpan={9} className="p-4 text-center text-muted-foreground">
                        Aucune prime configurée.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {gainsPreview && (
              <div className="rounded-xl bg-secondary/50 p-3 space-y-1">
                <div className="flex justify-between">
                  <span>Salaire de base</span>
                  <span>{fmt(gainsPreview.base_salary)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Total des primes et autres gains</span>
                  <span>{fmt(gainsPreview.total_gains - gainsPreview.base_salary)}</span>
                </div>
                <div className="flex justify-between font-semibold border-t border-border pt-1">
                  <span>Total des gains</span>
                  <span>{fmt(gainsPreview.total_gains)}</span>
                </div>
                <div className="flex justify-between text-destructive">
                  <span>Total des retenues</span>
                  <span>− {fmt(gainsPreview.total_deductions)}</span>
                </div>
                <div className="flex justify-between font-bold text-base border-t border-border pt-1">
                  <span>Net à payer</span>
                  <span>{fmt(gainsPreview.net_payable)}</span>
                </div>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setGainsTeacher(null)} disabled={gainsBusy}>
              Annuler
            </Button>
            <Button onClick={saveGains} disabled={gainsBusy}>
              {gainsBusy ? "..." : "Enregistrer"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={!!editTeacher} onOpenChange={(o) => !o && setEditTeacher(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Modifier — {editTeacher?.full_name}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 text-sm">
            <div>
              <Label htmlFor="edit-full-name">Nom complet</Label>
              <Input
                id="edit-full-name"
                value={editForm.full_name}
                onChange={(e) => setEditForm({ ...editForm, full_name: e.target.value })}
              />
            </div>
            <div>
              <Label htmlFor="edit-matricule">Matricule</Label>
              <Input
                id="edit-matricule"
                value={editForm.matricule}
                onChange={(e) => setEditForm({ ...editForm, matricule: e.target.value })}
              />
            </div>
            <div>
              <Label htmlFor="edit-salary">Salaire de base de référence ({sym})</Label>
              <Input
                id="edit-salary"
                type="number"
                value={editForm.monthly_salary}
                onChange={(e) =>
                  setEditForm({ ...editForm, monthly_salary: Number(e.target.value) })
                }
              />
            </div>
            <div>
              <Label htmlFor="edit-rem-type">Type de rémunération</Label>
              <Select
                value={editForm.remuneration_type}
                onValueChange={(v) => setEditForm({ ...editForm, remuneration_type: v as RemType })}
              >
                <SelectTrigger id="edit-rem-type">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(["base", "gross", "net"] as RemType[]).map((t) => (
                    <SelectItem key={t} value={t}>
                      {REMUNERATION_TYPE_LABELS[t]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label htmlFor="edit-contract">
                Montant contractuel ({REMUNERATION_TYPE_LABELS[editForm.remuneration_type]}) ({sym})
              </Label>
              <Input
                id="edit-contract"
                type="number"
                value={editForm.contract_amount}
                onChange={(e) =>
                  setEditForm({ ...editForm, contract_amount: Number(e.target.value) })
                }
              />
              <p className="text-xs text-muted-foreground mt-1">
                Montant négocié selon le type de rémunération choisi.
              </p>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditTeacher(null)} disabled={editBusy}>
              Annuler
            </Button>
            <Button onClick={saveTeacher} disabled={editBusy}>
              {editBusy ? "..." : "Enregistrer"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!rulesTeacher} onOpenChange={(o) => !o && setRulesTeacher(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Règles applicables — {rulesTeacher?.full_name}</DialogTitle>
          </DialogHeader>
          <p className="text-xs text-muted-foreground">
            Désactivez les retenues, cotisations ou impôts qui ne s'appliquent pas à cet enseignant.
            Les bulletins déjà générés ne changent pas.
          </p>
          <div className="max-h-[50vh] overflow-y-auto divide-y divide-border">
            {rules.map((r) => (
              <div key={r.code} className="flex items-center justify-between gap-3 py-2">
                <div>
                  <div className="text-sm font-medium">{r.label}</div>
                  <div className="text-[11px] text-muted-foreground font-mono">{r.code}</div>
                </div>
                <Switch
                  checked={activeCodes.has(r.code)}
                  onCheckedChange={(v) => toggleRule(r.code, v)}
                />
              </div>
            ))}
            {rules.length === 0 && (
              <p className="py-4 text-sm text-muted-foreground">
                Aucune règle de paie active. Configurez-les dans Paramètres de paie.
              </p>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRulesTeacher(null)}>
              Annuler
            </Button>
            <Button onClick={saveRules} disabled={rulesBusy}>
              {rulesBusy ? "..." : "Enregistrer"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
