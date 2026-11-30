import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/FormDialog";
import { useMemo, useState } from "react";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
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
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import { Plus, Lock, FileText, Trash2 } from "lucide-react";
import { useAppSettings } from "@/lib/app-settings";
import { printBulletin } from "@/lib/print";
import { useConfirm } from "@/lib/confirm";

export const Route = createFileRoute("/_app/council")({ component: CouncilPage });

const DECISIONS = [
  "",
  "Encouragements",
  "Tableau d'honneur",
  "Félicitations",
  "Avertissement travail",
  "Avertissement conduite",
  "Blâme",
];

function NewSessionDialog({ classes, year, onDone }: any) {
  const [open, setOpen] = useState(false);
  const [v, setV] = useState({
    class_id: "",
    term: "T1",
    held_on: new Date().toISOString().slice(0, 10),
    general_chair: "",
  });
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>
          <Plus className="size-4" /> Nouveau conseil
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Nouveau conseil de classe</DialogTitle>
        </DialogHeader>
        <form
          className="space-y-3"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!v.class_id) return toast.error("Classe requise");
            const { error } = await supabase.from("council_sessions").insert({ ...v, year });
            if (error) return toast.error(error.message);
            toast.success("Conseil créé");
            setOpen(false);
            onDone();
          }}
        >
          <div>
            <Label>Classe</Label>
            <Select value={v.class_id} onValueChange={(x) => setV({ ...v, class_id: x })}>
              <SelectTrigger>
                <SelectValue placeholder="Classe" />
              </SelectTrigger>
              <SelectContent>
                {classes.map((c: any) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <Label>Trimestre</Label>
              <Select value={v.term} onValueChange={(x) => setV({ ...v, term: x })}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="T1">T1</SelectItem>
                  <SelectItem value="T2">T2</SelectItem>
                  <SelectItem value="T3">T3</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Date</Label>
              <Input
                type="date"
                value={v.held_on}
                onChange={(e) => setV({ ...v, held_on: e.target.value })}
              />
            </div>
          </div>
          <div>
            <Label>Président</Label>
            <Input
              value={v.general_chair}
              onChange={(e) => setV({ ...v, general_chair: e.target.value })}
            />
          </div>
          <DialogFooter>
            <Button type="submit">Créer</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function SessionEditor({ session, onClose }: any) {
  const askConfirm = useConfirm();
  const qc = useQueryClient();
  const { hasRole } = useAuth();
  const isAdmin = hasRole("admin");
  const finalized = session.status === "finalized";

  const { data: students = [] } = useQuery({
    queryKey: ["council-students", session.class_id],
    queryFn: async () =>
      (
        await supabase
          .from("students")
          .select("id, full_name, matricule, gender, classes(level)")
          .eq("class_id", session.class_id)
          .eq("status", "actif")
          .order("full_name")
      ).data ?? [],
  });
  const { data: subjects = [] } = useQuery({
    queryKey: ["subjects"],
    queryFn: async () =>
      (await supabase.from("subjects").select("id, name, coefficient").order("name")).data ?? [],
  });
  const { data: appr = [] } = useQuery({
    queryKey: ["council-appr", session.id],
    queryFn: async () =>
      (await supabase.from("council_appreciations").select("*").eq("session_id", session.id))
        .data ?? [],
  });
  const { data: classGrades = [] } = useQuery({
    queryKey: ["council-grades", session.class_id, session.term],
    queryFn: async () =>
      (
        await supabase
          .from("grades")
          .select("student_id, subject_id, score, max_score, kind, term")
          .eq("term", session.term)
          .in(
            "student_id",
            (
              (await supabase.from("students").select("id").eq("class_id", session.class_id))
                .data ?? []
            ).map((s: any) => s.id),
          )
      ).data ?? [],
  });
  const { data: levelCoefs = [] } = useQuery({
    queryKey: ["subject_level_coefficients"],
    queryFn: async () =>
      (await supabase.from("subject_level_coefficients").select("subject_id, level, coefficient"))
        .data ?? [],
  });

  const coefMap = new Map<string, number>();
  levelCoefs.forEach((r: any) =>
    coefMap.set(`${r.subject_id}|${r.level ?? ""}`, Number(r.coefficient)),
  );
  const getCoef = (subjectId: string, level: string | null | undefined, fallback: number) => {
    if (level && coefMap.has(`${subjectId}|${level}`)) return coefMap.get(`${subjectId}|${level}`)!;
    return Number(fallback ?? 1);
  };
  const computeSubjMoy = (rows: any[]): number | null => {
    if (!rows.length) return null;
    const devs: number[] = [];
    const comps: number[] = [];
    rows.forEach((g: any) => {
      const v = (Number(g.score) / Number(g.max_score)) * 20;
      if (g.kind === "composition") comps.push(v);
      else devs.push(v);
    });
    const avgDev = devs.length ? devs.reduce((a, b) => a + b, 0) / devs.length : null;
    const compo = comps.length ? comps.reduce((a, b) => a + b, 0) / comps.length : null;
    if (avgDev !== null && compo !== null) return (avgDev + compo * 2) / 3;
    if (avgDev !== null) return avgDev;
    return compo;
  };
  const subjectMoy = (studentId: string, subjectId: string): number | null => {
    const rows = (classGrades as any[]).filter(
      (g) => g.student_id === studentId && g.subject_id === subjectId,
    );
    return computeSubjMoy(rows);
  };
  const studentGeneralMoy = (studentId: string): number | null => {
    const student = (students as any[]).find((s) => s.id === studentId);
    const level = student?.classes?.level;
    const subjMap: Record<string, any[]> = {};
    (classGrades as any[])
      .filter((g) => g.student_id === studentId)
      .forEach((g) => {
        (subjMap[g.subject_id] ||= []).push(g);
      });
    let totC = 0;
    let totP = 0;
    Object.entries(subjMap).forEach(([sid, rows]) => {
      const moy = computeSubjMoy(rows);
      if (moy === null) return;
      const subj = (subjects as any[]).find((s) => s.id === sid);
      const coef = getCoef(sid, level, subj?.coefficient ?? 1);
      totC += coef;
      totP += moy * coef;
    });
    return totC > 0 ? totP / totC : null;
  };
  const ranking = (students as any[])
    .map((s) => ({ id: s.id, moy: studentGeneralMoy(s.id) }))
    .filter((r) => r.moy !== null)
    .sort((a, b) => (b.moy as number) - (a.moy as number));
  const rankOf = (studentId: string): number | null => {
    const idx = ranking.findIndex((r) => r.id === studentId);
    return idx >= 0 ? idx + 1 : null;
  };

  const find = (studentId: string, subjectId: string | null) =>
    appr.find(
      (a: any) =>
        a.student_id === studentId &&
        (subjectId ? a.subject_id === subjectId : a.subject_id === null),
    );

  const upsert = async (studentId: string, subjectId: string | null, patch: any) => {
    const existing = find(studentId, subjectId);
    if (existing) {
      await supabase.from("council_appreciations").update(patch).eq("id", existing.id);
    } else {
      await supabase
        .from("council_appreciations")
        .insert({ session_id: session.id, student_id: studentId, subject_id: subjectId, ...patch });
    }
    qc.invalidateQueries({ queryKey: ["council-appr", session.id] });
  };

  const finalize = async () => {
    if (
      !(await askConfirm({
        title: "Finaliser le conseil",
        description: "Les appréciations ne pourront plus être modifiées.",
        confirmLabel: "Finaliser",
        destructive: false,
      }))
    )
      return;
    await supabase.from("council_sessions").update({ status: "finalized" }).eq("id", session.id);
    toast.success("Conseil finalisé");
    qc.invalidateQueries({ queryKey: ["council_sessions"] });
    onClose();
  };

  const printPV = () => {
    const rows = students.map((s: any) => {
      const general = find(s.id, null);
      const moy = studentGeneralMoy(s.id);
      const rk = rankOf(s.id);
      return [
        s.matricule ?? "—",
        s.full_name,
        moy !== null ? moy.toFixed(2) : "—",
        rk !== null ? `${rk}/${ranking.length}` : "—",
        general?.appreciation ?? "—",
        general?.decision ?? "—",
      ];
    });
    printBulletin({
      title: `PV Conseil de classe — ${session.term} (${session.year})`,
      meta: {
        "Date :": session.held_on ?? "—",
        "Président :": session.general_chair ?? "—",
        "Statut :": session.status,
      },
      columns: ["Matricule", "Élève", "Moyenne", "Rang", "Appréciation générale", "Décision"],
      rows,
      orientation: "landscape",
    });
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-[95vw] max-h-[90vh] overflow-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            Conseil — {session.term} {session.year}
            {finalized && (
              <span className="text-xs px-2 py-0.5 rounded bg-secondary inline-flex items-center gap-1">
                <Lock className="size-3" /> Finalisé
              </span>
            )}
          </DialogTitle>
        </DialogHeader>
        <div className="flex gap-2 mb-2">
          <Button size="sm" variant="outline" onClick={printPV}>
            <FileText className="size-4" /> PV PDF
          </Button>
          {isAdmin && !finalized && (
            <Button size="sm" onClick={finalize}>
              <Lock className="size-4" /> Finaliser
            </Button>
          )}
        </div>
        <div className="overflow-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-secondary">
                <th className="p-2 text-left sticky left-0 bg-secondary">Élève</th>
                {subjects.map((sb: any) => (
                  <th key={sb.id} className="p-2 text-left min-w-[150px]">
                    {sb.name}
                  </th>
                ))}
                <th className="p-2 text-left min-w-[200px]">Appréciation générale</th>
                <th className="p-2 text-left min-w-[160px]">Décision</th>
              </tr>
            </thead>
            <tbody>
              {students.map((s: any) => {
                const general = find(s.id, null);
                const gMoy = studentGeneralMoy(s.id);
                const gRk = rankOf(s.id);
                return (
                  <tr key={s.id} className="border-b">
                    <td className="p-2 font-medium sticky left-0 bg-card">
                      {s.full_name}
                      <div className="text-[10px] text-muted-foreground font-mono font-normal">
                        #{s.matricule || String(s.id).slice(0, 8).toUpperCase()}
                      </div>
                      <div className="text-[11px] mt-1 flex gap-2">
                        <span className="font-semibold text-primary">
                          {gMoy !== null ? `${gMoy.toFixed(2)}/20` : "— /20"}
                        </span>
                        {gRk !== null && (
                          <span className="text-muted-foreground">
                            Rang {gRk}/{ranking.length}
                          </span>
                        )}
                      </div>
                    </td>
                    {subjects.map((sb: any) => {
                      const a = find(s.id, sb.id);
                      const m = subjectMoy(s.id, sb.id);
                      return (
                        <td key={sb.id} className="p-1">
                          <div className="text-[10px] font-semibold text-primary mb-0.5">
                            {m !== null ? `${m.toFixed(2)}/20` : "—"}
                          </div>
                          <Textarea
                            disabled={finalized}
                            rows={2}
                            defaultValue={a?.appreciation ?? ""}
                            onBlur={(e) => {
                              const val = e.target.value;
                              if (val !== (a?.appreciation ?? ""))
                                upsert(s.id, sb.id, { appreciation: val });
                            }}
                            className="text-xs min-h-0"
                          />
                        </td>
                      );
                    })}
                    <td className="p-1">
                      <Textarea
                        disabled={finalized}
                        rows={2}
                        defaultValue={general?.appreciation ?? ""}
                        onBlur={(e) => {
                          const val = e.target.value;
                          if (val !== (general?.appreciation ?? ""))
                            upsert(s.id, null, { appreciation: val });
                        }}
                        className="text-xs min-h-0"
                      />
                    </td>
                    <td className="p-1">
                      <Select
                        disabled={finalized}
                        value={general?.decision ?? ""}
                        onValueChange={(v) => upsert(s.id, null, { decision: v })}
                      >
                        <SelectTrigger className="text-xs h-8">
                          <SelectValue placeholder="—" />
                        </SelectTrigger>
                        <SelectContent>
                          {DECISIONS.filter(Boolean).map((d) => (
                            <SelectItem key={d} value={d}>
                              {d}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function CouncilPage() {
  const askConfirm = useConfirm();
  const { hasRole } = useAuth();
  const isAdmin = hasRole("admin");
  const settings = useAppSettings();
  const qc = useQueryClient();
  const [editing, setEditing] = useState<any>(null);

  const { data: classes = [] } = useQuery({
    queryKey: ["classes"],
    queryFn: async () => (await supabase.from("classes").select("*").order("name")).data ?? [],
  });
  const { data: sessions = [] } = useQuery({
    queryKey: ["council_sessions", settings.academic_year],
    queryFn: async () =>
      (
        await supabase
          .from("council_sessions")
          .select("*, classes(name)")
          .eq("year", settings.academic_year)
          .order("held_on", { ascending: false })
      ).data ?? [],
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ["council_sessions"] });

  return (
    <div>
      <PageHeader
        title="Conseils de classe"
        description={`Année ${settings.academic_year}`}
        action={
          isAdmin && (
            <NewSessionDialog classes={classes} year={settings.academic_year} onDone={refresh} />
          )
        }
      />
      {sessions.length === 0 ? (
        <div className="bg-card rounded-2xl border border-border text-center py-10 text-muted-foreground text-sm">
          Aucun conseil pour cette année.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {sessions.map((s: any) => (
            <div key={s.id} className="bg-card rounded-2xl border border-border p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-semibold">
                    {s.classes?.name} — {s.term}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {s.held_on ?? "—"}
                    {s.general_chair ? ` · ${s.general_chair}` : ""}
                  </div>
                  <div className="mt-2 inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded bg-secondary">
                    {s.status === "finalized" ? (
                      <>
                        <Lock className="size-3" /> Finalisé
                      </>
                    ) : (
                      "Brouillon"
                    )}
                  </div>
                </div>
                {isAdmin && (
                  <Button
                    size="icon"
                    variant="ghost"
                    onClick={async () => {
                      if (
                        !(await askConfirm({
                          description:
                            "Supprimer ce conseil et toutes les appréciations associées ?",
                        }))
                      )
                        return;
                      await supabase.from("council_sessions").delete().eq("id", s.id);
                      refresh();
                    }}
                  >
                    <Trash2 className="size-4 text-destructive" />
                  </Button>
                )}
              </div>
              <Button
                size="sm"
                variant="outline"
                className="mt-3 w-full"
                onClick={() => setEditing(s)}
              >
                Ouvrir
              </Button>
            </div>
          ))}
        </div>
      )}
      {editing && <SessionEditor session={editing} onClose={() => setEditing(null)} />}
    </div>
  );
}
