import { createFileRoute, Link } from "@tanstack/react-router";
import { useState, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/FormDialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { toast } from "sonner";
import {
  ArrowRight,
  GraduationCap,
  History,
  Printer,
  RotateCcw,
  Trash2,
  Undo2,
  Users,
  Wand2,
} from "lucide-react";
import { useAppSettings } from "@/lib/app-settings";
import { useAuth } from "@/lib/auth";
import { printBulletin } from "@/lib/print";

export const Route = createFileRoute("/_app/promotion")({
  component: PromotionPage,
});

type ClassRow = { id: string; name: string; level: string | null; year: string | null };
type StudentRow = {
  id: string;
  full_name: string;
  matricule: string | null;
  class_id: string | null;
};

const GRADUATED = "__graduated__";
const KEEP = "__keep__";

const TERMS = ["T1", "T2", "T3"];

/** Progression scolaire (sénégalaise) utilisée pour la suggestion automatique. */
const LEVEL_ORDER = [
  "ci",
  "cp",
  "ce1",
  "ce2",
  "cm1",
  "cm2",
  "6e",
  "5e",
  "4e",
  "3e",
  "2nde",
  "1ere",
  "tle",
];

function normalizeLevel(raw: string | null): string | null {
  if (!raw) return null;
  const s = raw
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s|\.|-/g, "")
    .replace("eme", "e")
    .replace("ere", "ere")
    .replace("seconde", "2nde")
    .replace("premiere", "1ere")
    .replace("terminale", "tle");
  const found = LEVEL_ORDER.find((l) => s === l || s.startsWith(l));
  return found ?? null;
}

function nextLevel(raw: string | null): string | null {
  const cur = normalizeLevel(raw);
  if (!cur) return null;
  const i = LEVEL_ORDER.indexOf(cur);
  if (i < 0) return null;
  return i === LEVEL_ORDER.length - 1 ? GRADUATED : LEVEL_ORDER[i + 1];
}

/** Moyenne d'une matière /20 : (moy devoirs + compo×2) / 3 */
function subjectAverage(rows: any[]): number {
  const devs: number[] = [];
  const comps: number[] = [];
  for (const g of rows) {
    const v = (Number(g.score) / Number(g.max_score)) * 20;
    if (g.kind === "composition") comps.push(v);
    else devs.push(v);
  }
  const avgDev = devs.length ? devs.reduce((a, b) => a + b, 0) / devs.length : null;
  const compo = comps.length ? comps.reduce((a, b) => a + b, 0) / comps.length : null;
  if (avgDev !== null && compo !== null) return (avgDev + compo * 2) / 3;
  if (avgDev !== null) return avgDev;
  return compo ?? 0;
}

function PromotionPage() {
  const settings = useAppSettings();
  const currentYear = settings.academic_year;
  const { hasRole } = useAuth();
  const isAdmin = hasRole("admin");
  const qc = useQueryClient();

  const { data: classes = [], isLoading } = useQuery({
    queryKey: ["promotion-classes"],
    queryFn: async () => {
      const { data } = await supabase.from("classes").select("id, name, level, year").order("name");
      return (data ?? []) as ClassRow[];
    },
  });

  const { data: students = [] } = useQuery({
    queryKey: ["promotion-students"],
    queryFn: async () => {
      const { data } = await supabase
        .from("students")
        .select("id, full_name, matricule, class_id")
        .in("status", ["active", "actif"])
        .order("full_name");
      return (data ?? []) as StudentRow[];
    },
  });

  const { data: grades = [] } = useQuery({
    queryKey: ["promotion-grades"],
    queryFn: async () =>
      (
        await supabase
          .from("grades")
          .select(
            "student_id, subject_id, term, kind, score, max_score, class_id, year, students(class_id, classes(year, level)), subjects(coefficient)",
          )
      ).data ?? [],
  });

  const { data: levelCoefs = [] } = useQuery({
    queryKey: ["subject_level_coefficients"],
    queryFn: async () =>
      (await supabase.from("subject_level_coefficients").select("subject_id, level, coefficient"))
        .data ?? [],
  });

  const coefMap = useMemo(() => {
    const m = new Map<string, number>();
    for (const r of levelCoefs as any[])
      m.set(`${r.subject_id}|${r.level ?? ""}`, Number(r.coefficient));
    return m;
  }, [levelCoefs]);

  const counts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const s of students) if (s.class_id) map[s.class_id] = (map[s.class_id] ?? 0) + 1;
    return map;
  }, [students]);

  /** Moyenne annuelle par élève (moyenne des trimestres disponibles de l'année en cours). */
  const annualAverages = useMemo(() => {
    const yearGrades = (grades as any[]).filter(
      (g) => (g.year ?? g.students?.classes?.year ?? currentYear) === currentYear,
    );
    const byStudent = new Map<string, any[]>();
    for (const g of yearGrades) {
      const arr = byStudent.get(g.student_id) ?? [];
      arr.push(g);
      byStudent.set(g.student_id, arr);
    }
    const out: Record<string, { moy: number; terms: number } | null> = {};
    for (const [sid, rows] of byStudent) {
      const level = rows[0]?.students?.classes?.level ?? null;
      const termAvgs: number[] = [];
      for (const t of TERMS) {
        const tr = rows.filter((r) => r.term === t);
        if (!tr.length) continue;
        const bySubj = new Map<string, any[]>();
        for (const r of tr) {
          const arr = bySubj.get(r.subject_id) ?? [];
          arr.push(r);
          bySubj.set(r.subject_id, arr);
        }
        let pts = 0;
        let coefs = 0;
        for (const [subjectId, srows] of bySubj) {
          const coef =
            level && coefMap.has(`${subjectId}|${level}`)
              ? coefMap.get(`${subjectId}|${level}`)!
              : Number(srows[0]?.subjects?.coefficient ?? 1);
          pts += subjectAverage(srows) * coef;
          coefs += coef;
        }
        if (coefs > 0) termAvgs.push(pts / coefs);
      }
      out[sid] =
        termAvgs.length > 0
          ? { moy: termAvgs.reduce((a, b) => a + b, 0) / termAvgs.length, terms: termAvgs.length }
          : null;
    }
    return out;
  }, [grades, coefMap, currentYear]);

  /** Année scolaire suivante : "2025-2026" -> "2026-2027". */
  const nextAcademicYear = (raw: string): string => {
    const m = raw.match(/(\d{4})\s*-\s*(\d{4})/);
    if (m) return `${Number(m[1]) + 1}-${Number(m[2]) + 1}`;
    const n = Number(raw);
    if (!Number.isNaN(n)) return `${n + 1}`;
    return raw;
  };

  const computedNextYear = useMemo(
    () => (currentYear ? nextAcademicYear(currentYear) : currentYear),
    [currentYear],
  );

  const years = useMemo(() => {
    const set = new Set<string>();
    for (const c of classes) if (c.year) set.add(c.year);
    if (currentYear) set.add(currentYear);
    if (computedNextYear) set.add(computedNextYear);
    return [...set].sort();
  }, [classes, currentYear, computedNextYear]);

  const [targetYear, setTargetYear] = useState<string | null>(null);
  const effectiveTargetYear = useMemo(() => {
    if (targetYear) return targetYear;
    return computedNextYear ?? currentYear;
  }, [targetYear, computedNextYear, currentYear]);

  const sourceClasses = useMemo(
    () => classes.filter((c) => (c.year ?? currentYear) === currentYear),
    [classes, currentYear],
  );
  const targetClasses = useMemo(
    () => classes.filter((c) => (c.year ?? currentYear) === effectiveTargetYear),
    [classes, currentYear, effectiveTargetYear],
  );

  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [threshold, setThreshold] = useState(10);
  const [noGradesPass, setNoGradesPass] = useState<"repeat" | "pass">("repeat");
  /** Décisions manuelles par élève : "pass" | "repeat" | "graduate" */
  const [overrides, setOverrides] = useState<Record<string, "pass" | "repeat" | "graduate">>({});
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [detailClass, setDetailClass] = useState<string | null>(null);
  const [openBatch, setOpenBatch] = useState<string | null>(null);
  const [revertBatchId, setRevertBatchId] = useState<string | null>(null);
  const [deleteBatchId, setDeleteBatchId] = useState<string | null>(null);

  const { data: batches = [] } = useQuery({
    queryKey: ["promotion-batches"],
    queryFn: async () => {
      const { data } = await supabase
        .from("promotion_batches")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(20);
      return (data ?? []) as any[];
    },
  });

  const { data: batchMoves = [] } = useQuery({
    queryKey: ["promotion-moves", openBatch],
    enabled: !!openBatch,
    queryFn: async () => {
      const { data } = await supabase
        .from("promotion_moves")
        .select("id, action, from_class_id, to_class_id, student_id, students(full_name)")
        .eq("batch_id", openBatch!);
      return (data ?? []) as any[];
    },
  });

  const className = (id: string | null) =>
    id ? (classes.find((c) => c.id === id)?.name ?? "—") : "—";

  const refreshAll = () => {
    qc.invalidateQueries({ queryKey: ["promotion-batches"] });
    qc.invalidateQueries({ queryKey: ["promotion-moves"] });
    qc.invalidateQueries({ queryKey: ["promotion-students"] });
  };

  const revertBatch = async (id: string) => {
    setBusy(true);
    try {
      const { data, error } = await supabase.rpc("revert_promotion_batch", { _batch_id: id });
      if (error) throw error;
      const n = (data as any)?.[0]?.reverted_count ?? 0;
      toast.success(`${n} élève(s) remis dans leur classe d'origine.`);
      refreshAll();
      setRevertBatchId(null);
    } catch (e: any) {
      toast.error(e?.message ?? "Erreur");
    } finally {
      setBusy(false);
    }
  };

  const deleteBatch = async (id: string) => {
    setBusy(true);
    try {
      const { error } = await supabase.rpc("delete_promotion_batch", { _batch_id: id });
      if (error) throw error;
      toast.success("Historique de passage supprimé.");
      if (openBatch === id) setOpenBatch(null);
      refreshAll();
      setDeleteBatchId(null);
    } catch (e: any) {
      toast.error(e?.message ?? "Erreur");
    } finally {
      setBusy(false);
    }
  };

  const revertMove = async (id: string) => {
    try {
      const { error } = await supabase.rpc("revert_promotion_move", { _move_id: id });
      if (error) throw error;
      toast.success("Élève remis dans sa classe d'origine.");
      refreshAll();
    } catch (e: any) {
      toast.error(e?.message ?? "Erreur");
    }
  };

  const changeMoveClass = async (id: string, toClass: string) => {
    try {
      const { error } = await supabase.rpc("update_promotion_move", {
        _move_id: id,
        _to_class: toClass,
      });
      if (error) throw error;
      toast.success("Classe corrigée.");
      refreshAll();
    } catch (e: any) {
      toast.error(e?.message ?? "Erreur");
    }
  };

  const suggest = () => {
    const next: Record<string, string> = {};
    let matched = 0;
    for (const c of sourceClasses) {
      const nl = nextLevel(c.level);
      if (!nl) continue;
      if (nl === GRADUATED) {
        next[c.id] = GRADUATED;
        matched++;
        continue;
      }
      const target = targetClasses.find(
        (t) => t.id !== c.id && normalizeLevel(t.level ?? t.name) === nl,
      );
      if (target) {
        next[c.id] = target.id;
        matched++;
      }
    }
    setMapping((m) => ({ ...m, ...next }));
    if (matched === 0)
      toast.error(`Aucune classe de niveau supérieur trouvée pour ${effectiveTargetYear}.`);
    else toast.success(`${matched} correspondance(s) suggérée(s).`);
  };

  /** Décision automatique (moyenne) puis surcharge manuelle éventuelle. */
  const decisionFor = (
    studentId: string,
    classId: string,
  ): "pass" | "repeat" | "graduate" | null => {
    const dest = mapping[classId];
    if (!dest || dest === KEEP) return null;
    const manual = overrides[studentId];
    if (manual) return manual;
    const avg = annualAverages[studentId];
    const admitted = avg ? avg.moy >= threshold : noGradesPass === "pass";
    if (!admitted) return "repeat";
    return dest === GRADUATED ? "graduate" : "pass";
  };

  const moves = useMemo(() => {
    const list: {
      student_id: string;
      to_class: string | null;
      action: "move" | "repeat" | "graduate";
    }[] = [];
    for (const s of students) {
      if (!s.class_id) continue;
      const d = decisionFor(s.id, s.class_id);
      if (!d) continue;
      if (d === "pass")
        list.push({ student_id: s.id, to_class: mapping[s.class_id]!, action: "move" });
      else if (d === "graduate")
        list.push({ student_id: s.id, to_class: null, action: "graduate" });
      else list.push({ student_id: s.id, to_class: null, action: "repeat" });
    }
    return list;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [students, mapping, overrides, threshold, noGradesPass, annualAverages]);

  const summary = useMemo(() => {
    const move = moves.filter((m) => m.action === "move").length;
    const grad = moves.filter((m) => m.action === "graduate").length;
    const rep = moves.filter((m) => m.action === "repeat").length;
    const mapped = sourceClasses.filter((c) => mapping[c.id] && mapping[c.id] !== KEEP).length;
    return { move, grad, rep, mapped };
  }, [moves, sourceClasses, mapping]);

  /** Impression de la liste prévue (avant application). */
  const printPlanned = (kind: "promoted" | "repeated") => {
    const list = moves.filter((m) =>
      kind === "promoted" ? m.action !== "repeat" : m.action === "repeat",
    );
    if (list.length === 0) {
      toast.error("Aucun élève dans cette liste.");
      return;
    }
    const rows = list.map((m) => {
      const s = students.find((st) => st.id === m.student_id);
      const avg = annualAverages[m.student_id]?.moy;
      return [
        s?.matricule ?? "—",
        s?.full_name ?? "—",
        className(s?.class_id ?? null),
        m.action === "graduate"
          ? "🎓 Diplômé"
          : m.action === "move"
            ? className(m.to_class)
            : "Redouble",
        typeof avg === "number" ? avg.toFixed(2) : "—",
      ];
    });
    printBulletin({
      title:
        kind === "promoted"
          ? `Liste des élèves promus — ${currentYear} → ${effectiveTargetYear}`
          : `Liste des élèves redoublants — ${currentYear}`,
      meta: { "Année d'origine": currentYear ?? "—", "Année cible": effectiveTargetYear ?? "—" },
      columns: ["Matricule", "Élève", "Classe d'origine", "Destination", "Moyenne /20"],
      rows,
      footer: `Total : ${list.length} élève(s)`,
    });
  };

  /** Impression de la liste réellement appliquée (détail d'un lot). */
  const printBatchList = (kind: "promoted" | "repeated") => {
    const list = batchMoves.filter((m) =>
      kind === "promoted" ? m.action !== "repeat" : m.action === "repeat",
    );
    if (list.length === 0) {
      toast.error("Aucun élève dans cette liste.");
      return;
    }
    const rows = list.map((m) => [
      m.students?.full_name ?? "—",
      m.action === "graduate" ? "Diplômé" : m.action === "move" ? "Promu" : "Redouble",
      className(m.from_class_id),
      m.action === "graduate" ? "—" : className(m.to_class_id),
    ]);
    const b = batches.find((x) => x.id === openBatch);
    printBulletin({
      title:
        kind === "promoted"
          ? `Liste des élèves promus — ${b?.from_year ?? ""} → ${b?.to_year ?? ""}`
          : `Liste des élèves redoublants — ${b?.from_year ?? ""}`,
      meta: { "Année d'origine": b?.from_year ?? "—", "Année cible": b?.to_year ?? "—" },
      columns: ["Élève", "Décision", "Classe d'origine", "Classe d'arrivée"],
      rows,
      footer: `Total : ${list.length} élève(s)`,
    });
  };

  const apply = async () => {
    setBusy(true);
    try {
      if (moves.length === 0) {
        toast.error("Aucun élève concerné.");
        setBusy(false);
        return;
      }
      const { data, error } = await supabase.rpc("promote_students_individual", {
        _moves: moves as any,
        _from_year: currentYear ?? null,
        _to_year: effectiveTargetYear ?? null,
      });
      if (error) throw error;
      const r = (data?.[0] ?? { moved_count: 0, graduated_count: 0, repeated_count: 0 }) as {
        moved_count: number;
        graduated_count: number;
        repeated_count: number;
      };
      toast.success(
        `${r.moved_count} promu(s), ${r.graduated_count} diplômé(s), ${r.repeated_count} redoublant(s).`,
      );
      setMapping({});
      setOverrides({});
      setConfirm(false);
      refreshAll();
    } catch (e: any) {
      toast.error(e?.message ?? "Erreur");
    } finally {
      setBusy(false);
    }
  };

  const detailStudents = detailClass ? students.filter((s) => s.class_id === detailClass) : [];

  return (
    <div>
      <PageHeader
        title="Passage en classe supérieure"
        description={`Le passage est décidé par la moyenne annuelle de chaque élève (${currentYear}) : au-dessus du seuil l'élève monte, sinon il redouble. Vous pouvez ajuster élève par élève.`}
      />

      <div className="bg-card rounded-2xl border border-border p-4 mb-4 flex gap-3 flex-wrap items-center text-sm">
        <span className="flex items-center gap-2">
          Année cible
          <Select value={effectiveTargetYear} onValueChange={setTargetYear}>
            <SelectTrigger className="w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {years.map((y) => (
                <SelectItem key={y} value={y}>
                  {y}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </span>
        <span className="flex items-center gap-2">
          Moyenne de passage
          <Input
            type="number"
            step="0.5"
            min={0}
            max={20}
            value={threshold}
            onChange={(e) => setThreshold(Number(e.target.value))}
            className="w-20"
          />
          <span className="text-muted-foreground">/20</span>
        </span>
        <span className="flex items-center gap-2">
          Sans notes
          <Select value={noGradesPass} onValueChange={(v) => setNoGradesPass(v as any)}>
            <SelectTrigger className="w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="repeat">Redouble</SelectItem>
              <SelectItem value="pass">Passe quand même</SelectItem>
            </SelectContent>
          </Select>
        </span>
        <Button variant="outline" onClick={suggest} disabled={sourceClasses.length === 0}>
          <Wand2 className="size-4 mr-1" /> Suggérer automatiquement
        </Button>
        <Button
          className="ml-auto"
          disabled={summary.mapped === 0 || busy}
          onClick={() => setConfirm(true)}
        >
          Appliquer le passage
        </Button>
      </div>

      <div className="bg-card rounded-2xl border border-border p-4 mb-4 flex gap-4 flex-wrap text-sm">
        <span className="flex items-center gap-2">
          <Users className="size-4 text-primary" />
          <strong>{summary.move}</strong> promu(s)
        </span>
        <span className="flex items-center gap-2">
          <GraduationCap className="size-4 text-emerald-600" />
          <strong>{summary.grad}</strong> diplômé(s)
        </span>
        <span className="flex items-center gap-2">
          <RotateCcw className="size-4 text-amber-600" />
          <strong>{summary.rep}</strong> redoublant(s)
        </span>
        <span className="ml-auto flex gap-2 flex-wrap w-full sm:w-auto">
          <Button
            variant="outline"
            size="sm"
            className="flex-1 sm:flex-none justify-center"
            onClick={() => printPlanned("promoted")}
          >
            <Printer className="size-4 mr-1 shrink-0" />{" "}
            <span className="truncate">Imprimer les promus</span>
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="flex-1 sm:flex-none justify-center"
            onClick={() => printPlanned("repeated")}
          >
            <Printer className="size-4 mr-1 shrink-0" />{" "}
            <span className="truncate">Imprimer les redoublants</span>
          </Button>
        </span>
      </div>

      <div className="bg-card rounded-2xl border border-border overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-secondary/50">
            <tr>
              <th className="text-left p-3">Classe d'origine</th>
              <th className="p-3">Niveau</th>
              <th className="p-3 text-center">Élèves actifs</th>
              <th className="p-3 text-center">Moyenne classe</th>
              <th className="text-left p-3">
                <ArrowRight className="size-4 inline mr-1" /> Vers
              </th>
              <th className="p-3" />
            </tr>
          </thead>
          <tbody>
            {isLoading && (
              <tr>
                <td colSpan={6} className="p-6 text-center text-muted-foreground">
                  Chargement…
                </td>
              </tr>
            )}
            {sourceClasses.map((c) => {
              const cs = students.filter((s) => s.class_id === c.id);
              const avgs = cs
                .map((s) => annualAverages[s.id]?.moy)
                .filter((v): v is number => typeof v === "number");
              const classAvg = avgs.length ? avgs.reduce((a, b) => a + b, 0) / avgs.length : null;
              const passing = cs.filter(
                (s) =>
                  decisionFor(s.id, c.id) !== "repeat" && mapping[c.id] && mapping[c.id] !== KEEP,
              ).length;
              return (
                <tr key={c.id} className="border-t border-border">
                  <td className="p-3 font-medium">{c.name}</td>
                  <td className="p-3 text-center">
                    <Badge variant="outline">{c.level ?? "—"}</Badge>
                  </td>
                  <td className="p-3 text-center">{counts[c.id] ?? 0}</td>
                  <td className="p-3 text-center">
                    {classAvg !== null ? (
                      <span
                        className={classAvg >= threshold ? "text-emerald-600" : "text-amber-600"}
                      >
                        {classAvg.toFixed(2)}/20
                      </span>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </td>
                  <td className="p-3">
                    <Select
                      value={mapping[c.id] ?? KEEP}
                      onValueChange={(v) => setMapping((m) => ({ ...m, [c.id]: v }))}
                    >
                      <SelectTrigger className="w-64">
                        <SelectValue placeholder="Choisir destination" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value={KEEP}>— Aucune action —</SelectItem>
                        <SelectItem value={GRADUATED}>🎓 Diplômés (fin de cycle)</SelectItem>
                        {targetClasses
                          .filter((x) => x.id !== c.id)
                          .map((x) => (
                            <SelectItem key={x.id} value={x.id}>
                              {x.name} {x.year ? `(${x.year})` : ""}
                            </SelectItem>
                          ))}
                      </SelectContent>
                    </Select>
                  </td>
                  <td className="p-3 text-right whitespace-nowrap">
                    {mapping[c.id] && mapping[c.id] !== KEEP && (
                      <span className="text-muted-foreground mr-2">
                        {passing}/{cs.length} admis
                      </span>
                    )}
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setDetailClass(detailClass === c.id ? null : c.id)}
                    >
                      {detailClass === c.id ? "Masquer" : "Détail élèves"}
                    </Button>
                  </td>
                </tr>
              );
            })}
            {!isLoading && sourceClasses.length === 0 && (
              <tr>
                <td colSpan={6} className="p-6 text-center text-muted-foreground">
                  Aucune classe pour {currentYear}.{" "}
                  <Link to="/classes" className="text-primary underline">
                    Créer une classe
                  </Link>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {detailClass && (
        <div className="bg-card rounded-2xl border border-border overflow-x-auto mt-4">
          <div className="p-3 font-medium border-b border-border">
            Détail des élèves — {classes.find((c) => c.id === detailClass)?.name}
          </div>
          <table className="w-full text-sm">
            <thead className="bg-secondary/50">
              <tr>
                <th className="text-left p-3">Élève</th>
                <th className="p-3">Matricule</th>
                <th className="p-3 text-center">Moyenne annuelle</th>
                <th className="p-3 text-center">Trimestres</th>
                <th className="p-3 text-left">Décision</th>
              </tr>
            </thead>
            <tbody>
              {detailStudents.map((s) => {
                const avg = annualAverages[s.id];
                const d = decisionFor(s.id, detailClass);
                return (
                  <tr key={s.id} className="border-t border-border">
                    <td className="p-3 font-medium">{s.full_name}</td>
                    <td className="p-3 text-center text-muted-foreground">{s.matricule ?? "—"}</td>
                    <td className="p-3 text-center">
                      {avg ? (
                        <span
                          className={avg.moy >= threshold ? "text-emerald-600" : "text-amber-600"}
                        >
                          {avg.moy.toFixed(2)}/20
                        </span>
                      ) : (
                        <span className="text-muted-foreground">Pas de notes</span>
                      )}
                    </td>
                    <td className="p-3 text-center text-muted-foreground">{avg?.terms ?? 0}</td>
                    <td className="p-3">
                      {d === null ? (
                        <span className="text-muted-foreground">Définissez une destination</span>
                      ) : (
                        <Select
                          value={overrides[s.id] ?? d}
                          onValueChange={(v) => setOverrides((o) => ({ ...o, [s.id]: v as any }))}
                        >
                          <SelectTrigger className="w-52">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="pass">Passe en classe supérieure</SelectItem>
                            <SelectItem value="repeat">Redouble</SelectItem>
                            <SelectItem value="graduate">🎓 Diplômé</SelectItem>
                          </SelectContent>
                        </Select>
                      )}
                    </td>
                  </tr>
                );
              })}
              {detailStudents.length === 0 && (
                <tr>
                  <td colSpan={5} className="p-6 text-center text-muted-foreground">
                    Aucun élève actif dans cette classe.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      <div className="bg-card rounded-2xl border border-border mt-6 overflow-hidden">
        <div className="p-3 font-medium border-b border-border flex items-center gap-2">
          <History className="size-4 text-primary" /> Historique des passages
          <span className="text-muted-foreground text-xs font-normal">
            (annulez ou corrigez un passage déjà appliqué)
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-secondary/50">
              <tr>
                <th className="text-left p-3">Date</th>
                <th className="p-3">Année</th>
                <th className="p-3 text-center">Promus</th>
                <th className="p-3 text-center">Diplômés</th>
                <th className="p-3 text-center">Redoublants</th>
                <th className="p-3">Statut</th>
                <th className="p-3" />
              </tr>
            </thead>
            <tbody>
              {batches.map((b) => (
                <tr key={b.id} className="border-t border-border">
                  <td className="p-3">{new Date(b.created_at).toLocaleString("fr-FR")}</td>
                  <td className="p-3 text-center text-muted-foreground">
                    {b.from_year ?? "—"} → {b.to_year ?? "—"}
                  </td>
                  <td className="p-3 text-center">{b.moved_count}</td>
                  <td className="p-3 text-center">{b.graduated_count}</td>
                  <td className="p-3 text-center">{b.repeated_count}</td>
                  <td className="p-3">
                    {b.reverted_at ? (
                      <Badge variant="outline" className="text-amber-600">
                        Annulé
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="text-emerald-600">
                        Appliqué
                      </Badge>
                    )}
                  </td>
                  <td className="p-3 text-right whitespace-nowrap">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setOpenBatch(openBatch === b.id ? null : b.id)}
                    >
                      {openBatch === b.id ? "Masquer" : "Détail"}
                    </Button>
                    {isAdmin && !b.reverted_at && (
                      <Button
                        variant="outline"
                        size="sm"
                        className="ml-2"
                        disabled={busy}
                        onClick={() => setRevertBatchId(b.id)}
                      >
                        <Undo2 className="size-4 mr-1" /> Annuler
                      </Button>
                    )}
                    {isAdmin && (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="ml-2 text-destructive hover:text-destructive"
                        disabled={busy}
                        onClick={() => setDeleteBatchId(b.id)}
                      >
                        <Trash2 className="size-4 mr-1" /> Supprimer
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
              {batches.length === 0 && (
                <tr>
                  <td colSpan={7} className="p-6 text-center text-muted-foreground">
                    Aucun passage appliqué pour le moment.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {openBatch && (
          <div className="border-t border-border overflow-x-auto">
            <div className="flex flex-wrap justify-end gap-2 p-3 border-b border-border">
              <Button
                variant="outline"
                size="sm"
                className="flex-1 sm:flex-none justify-center"
                onClick={() => printBatchList("promoted")}
              >
                <Printer className="size-4 mr-1 shrink-0" />{" "}
                <span className="truncate">Imprimer les promus</span>
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="flex-1 sm:flex-none justify-center"
                onClick={() => printBatchList("repeated")}
              >
                <Printer className="size-4 mr-1 shrink-0" />{" "}
                <span className="truncate">Imprimer les redoublants</span>
              </Button>
            </div>
            <table className="w-full text-sm">
              <thead className="bg-secondary/30">
                <tr>
                  <th className="text-left p-3">Élève</th>
                  <th className="p-3">Action</th>
                  <th className="p-3">Classe d'origine</th>
                  <th className="p-3 text-left">Classe d'arrivée</th>
                  <th className="p-3" />
                </tr>
              </thead>
              <tbody>
                {batchMoves.map((m) => (
                  <tr key={m.id} className="border-t border-border">
                    <td className="p-3 font-medium">{m.students?.full_name ?? "—"}</td>
                    <td className="p-3 text-center">
                      <Badge variant="outline">
                        {m.action === "move"
                          ? "Promu"
                          : m.action === "graduate"
                            ? "Diplômé"
                            : "Redouble"}
                      </Badge>
                    </td>
                    <td className="p-3 text-center text-muted-foreground">
                      {className(m.from_class_id)}
                    </td>
                    <td className="p-3">
                      {isAdmin ? (
                        <Select
                          value={m.to_class_id ?? ""}
                          onValueChange={(v) => changeMoveClass(m.id, v)}
                        >
                          <SelectTrigger className="w-56">
                            <SelectValue placeholder="Choisir une classe" />
                          </SelectTrigger>
                          <SelectContent>
                            {classes.map((c) => (
                              <SelectItem key={c.id} value={c.id}>
                                {c.name} {c.year ? `(${c.year})` : ""}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      ) : (
                        className(m.to_class_id)
                      )}
                    </td>
                    <td className="p-3 text-right">
                      {isAdmin && (
                        <Button variant="ghost" size="sm" onClick={() => revertMove(m.id)}>
                          <Undo2 className="size-4 mr-1" /> Rétablir
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
                {batchMoves.length === 0 && (
                  <tr>
                    <td colSpan={5} className="p-6 text-center text-muted-foreground">
                      Aucun mouvement enregistré.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <AlertDialog open={!!revertBatchId} onOpenChange={(o) => !o && setRevertBatchId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Annuler ce passage de classe ?</AlertDialogTitle>
            <AlertDialogDescription>
              Chaque élève concerné retrouvera sa classe, son statut et sa mention redoublant
              d'avant le passage.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Retour</AlertDialogCancel>
            <AlertDialogAction
              disabled={busy}
              onClick={() => revertBatchId && revertBatch(revertBatchId)}
            >
              {busy ? "Annulation…" : "Confirmer l'annulation"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!deleteBatchId} onOpenChange={(o) => !o && setDeleteBatchId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Supprimer cet historique de passage ?</AlertDialogTitle>
            <AlertDialogDescription>
              L'historique et le détail de ses mouvements seront définitivement supprimés. Les
              élèves gardent leur classe actuelle : cette action n'annule pas le passage.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Retour</AlertDialogCancel>
            <AlertDialogAction
              disabled={busy}
              onClick={() => deleteBatchId && deleteBatch(deleteBatchId)}
            >
              {busy ? "Suppression…" : "Confirmer la suppression"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={confirm} onOpenChange={setConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirmer le passage en classe supérieure</AlertDialogTitle>
            <AlertDialogDescription>
              Sur la base d'une moyenne de passage de <strong>{threshold}/20</strong> :{" "}
              <strong>{summary.move}</strong> élève(s) promu(s), <strong>{summary.grad}</strong>{" "}
              diplômé(s) et <strong>{summary.rep}</strong> redoublant(s). Cette opération est
              irréversible.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Annuler</AlertDialogCancel>
            <AlertDialogAction onClick={apply} disabled={busy}>
              {busy ? "Application…" : "Confirmer"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
