import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/FormDialog";
import { Fragment, useEffect, useState } from "react";
import { useAuth } from "@/lib/auth";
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
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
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
import { Plus, FileText, Pencil, Trash2 } from "lucide-react";
import { printBulletin, printBulletins } from "@/lib/print";
import { useAppSettings } from "@/lib/app-settings";
import { useBulletinTemplate, mentionFor, appreciationFor } from "@/lib/bulletin-template";

export const Route = createFileRoute("/_app/grades")({
  component: GradesPage,
});

const TERMS = ["T1", "T2", "T3"];

function getMention(noteSur20: number): string {
  if (isNaN(noteSur20)) return "—";
  if (noteSur20 >= 16) return "Très bien";
  if (noteSur20 >= 14) return "Bien";
  if (noteSur20 >= 12) return "Assez bien";
  if (noteSur20 >= 10) return "Passable";
  if (noteSur20 >= 8) return "Insuffisant";
  return "Très insuffisant";
}

// Compute per-subject grade breakdown on /20.
// Formula: if both devoirs and composition exist => (avgDevoirs + compo*2) / 3
//          if only devoirs => avgDevoirs ; if only compo => compo
function computeSubjectBreakdown(rows: any[]) {
  const devs: number[] = [];
  const comps: number[] = [];
  rows.forEach((g: any) => {
    const v = (Number(g.score) / Number(g.max_score)) * 20;
    if (g.kind === "composition") comps.push(v);
    else devs.push(v);
  });
  const avgDev = devs.length ? devs.reduce((a, b) => a + b, 0) / devs.length : null;
  const compo = comps.length ? comps.reduce((a, b) => a + b, 0) / comps.length : null;
  let moy: number;
  if (avgDev !== null && compo !== null) moy = (avgDev + compo * 2) / 3;
  else if (avgDev !== null) moy = avgDev;
  else moy = compo ?? 0;
  return { avgDev, compo, moy, devCount: devs.length, compCount: comps.length };
}

function GradeDialog({
  students,
  subjects,
  classes,
  onDone,
  editing,
  open: openProp,
  onOpenChange,
  lockedSubjectId,
  subjectsByClass,
}: any) {
  const [openInner, setOpenInner] = useState(false);
  const isControlled = openProp !== undefined;
  const open = isControlled ? openProp : openInner;
  const setOpen = (o: boolean) => {
    if (!isControlled) setOpenInner(o);
    onOpenChange?.(o);
  };
  const [classId, setClassId] = useState<string>("");
  const [v, setV] = useState({
    student_id: "",
    subject_id: "",
    term: "T1",
    score: 0,
    max_score: 20,
    comment: "",
    kind: "devoir",
  });

  useEffect(() => {
    if (open) {
      if (editing) {
        setV({
          student_id: editing.student_id,
          subject_id: editing.subject_id,
          term: editing.term,
          score: Number(editing.score),
          max_score: Number(editing.max_score),
          comment: editing.comment ?? "",
          kind: editing.kind ?? "devoir",
        });
        setClassId(editing.students?.class_id ?? "");
      } else {
        setV({
          student_id: "",
          subject_id: lockedSubjectId ?? "",
          term: "T1",
          score: 0,
          max_score: 20,
          comment: "",
          kind: "devoir",
        });
        setClassId("");
      }
    }
  }, [open, editing, lockedSubjectId]);

  const filteredStudents = classId ? students.filter((s: any) => s.class_id === classId) : students;
  const allowedSubjectIds: Set<string> | null =
    subjectsByClass && classId ? (subjectsByClass.get(classId) ?? new Set<string>()) : null;
  const filteredSubjects = allowedSubjectIds
    ? subjects.filter((s: any) => allowedSubjectIds.has(s.id))
    : subjects;
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {!isControlled && (
        <DialogTrigger asChild>
          <Button>
            <Plus className="size-4" />
            Ajouter une note
          </Button>
        </DialogTrigger>
      )}
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{editing ? "Modifier la note" : "Nouvelle note"}</DialogTitle>
        </DialogHeader>
        <form
          className="space-y-3"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!v.student_id || !v.subject_id)
              return toast.error("Sélectionnez l'élève et la matière");
            const autoComment =
              v.max_score > 0 ? getMention((Number(v.score) / Number(v.max_score)) * 20) : "";
            const payload = { ...v, comment: v.comment?.trim() ? v.comment : autoComment };
            const { error } = editing
              ? await supabase.from("grades").update(payload).eq("id", editing.id)
              : await supabase.from("grades").insert(payload);
            if (error) return toast.error(error.message);
            toast.success(editing ? "Note modifiée" : "Note enregistrée");
            setOpen(false);
            onDone();
          }}
        >
          <div>
            <Label>Classe</Label>
            <Select
              value={classId || "all"}
              onValueChange={(val) => {
                setClassId(val === "all" ? "" : val);
                setV({ ...v, student_id: "" });
              }}
            >
              <SelectTrigger>
                <SelectValue placeholder="Filtrer par classe" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Toutes les classes</SelectItem>
                {classes.map((c: any) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>Élève</Label>
            <Select value={v.student_id} onValueChange={(val) => setV({ ...v, student_id: val })}>
              <SelectTrigger>
                <SelectValue placeholder="Élève" />
              </SelectTrigger>
              <SelectContent>
                {filteredStudents.length === 0 && (
                  <div className="px-2 py-1.5 text-sm text-muted-foreground">Aucun élève</div>
                )}
                {filteredStudents.map((s: any) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.full_name}
                    {` — #${s.matricule || String(s.id).slice(0, 8).toUpperCase()}`}
                    {s.classes?.name ? ` — ${s.classes.name}` : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>Matière</Label>
            <Select value={v.subject_id} onValueChange={(val) => setV({ ...v, subject_id: val })}>
              <SelectTrigger>
                <SelectValue placeholder="Matière" />
              </SelectTrigger>
              <SelectContent>
                {filteredSubjects.length === 0 && (
                  <div className="px-2 py-1.5 text-sm text-muted-foreground">
                    {classId ? "Aucune matière assignée pour cette classe" : "Aucune matière"}
                  </div>
                )}
                {filteredSubjects.map((s: any) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <Label>Trimestre</Label>
              <Select value={v.term} onValueChange={(val) => setV({ ...v, term: val })}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {TERMS.map((t) => (
                    <SelectItem key={t} value={t}>
                      {t}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Type</Label>
              <Select value={v.kind} onValueChange={(val) => setV({ ...v, kind: val })}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="devoir">Devoir</SelectItem>
                  <SelectItem value="composition">Composition</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <Label>Note</Label>
              <Input
                type="number"
                step="0.5"
                value={v.score}
                onChange={(e) => setV({ ...v, score: Number(e.target.value) })}
              />
            </div>
            <div>
              <Label>/ sur</Label>
              <Input
                type="number"
                value={v.max_score}
                onChange={(e) => setV({ ...v, max_score: Number(e.target.value) })}
              />
            </div>
          </div>
          <div>
            <Label>Commentaire</Label>
            <Input
              value={
                v.comment ||
                (v.max_score > 0 ? getMention((Number(v.score) / Number(v.max_score)) * 20) : "")
              }
              placeholder={
                v.max_score > 0
                  ? getMention((Number(v.score) / Number(v.max_score)) * 20)
                  : "Mention automatique"
              }
              onChange={(e) => setV({ ...v, comment: e.target.value })}
            />
            <p className="text-xs text-muted-foreground mt-1">
              Auto-rempli selon la note. Modifiable.
            </p>
          </div>
          <DialogFooter>
            <Button type="submit">{editing ? "Mettre à jour" : "Enregistrer"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function GradesPage() {
  const { hasRole, user } = useAuth();
  const qc = useQueryClient();
  const isAdmin = hasRole("admin");
  const isTeacherOnly = hasRole("teacher") && !isAdmin;
  const canEdit = isAdmin || hasRole("teacher");
  const settings = useAppSettings();
  const currentYear = settings.academic_year;
  const [term, setTerm] = useState("T1");
  const [classId, setClassId] = useState<string>("");
  const [studentId, setStudentId] = useState<string>("");
  const [sortBy, setSortBy] = useState<"subject" | "coefficient" | "student">("subject");
  const { template: tpl, loading: tplLoading } = useBulletinTemplate();
  const [pdfFormat, setPdfFormat] = useState<"A4" | "A5">("A4");
  const [pdfOrientation, setPdfOrientation] = useState<"portrait" | "landscape">("portrait");
  useEffect(() => {
    if (!tplLoading) {
      setPdfFormat(tpl.paper_format);
      setPdfOrientation(tpl.orientation);
    }
  }, [tplLoading, tpl.paper_format, tpl.orientation]);
  const [editing, setEditing] = useState<any>(null);
  const [viewStudentId, setViewStudentId] = useState<string | null>(null);
  const [gradeToDelete, setGradeToDelete] = useState<any>(null);

  // Current teacher profile (if user is a teacher)
  const { data: myTeacher } = useQuery({
    queryKey: ["my-teacher", user?.id],
    enabled: !!user?.id && isTeacherOnly,
    queryFn: async () =>
      (await supabase.from("teachers").select("id, subject").eq("user_id", user!.id).maybeSingle())
        .data,
  });
  const { data: myTeacherClasses = [] } = useQuery({
    queryKey: ["my-teacher-classes", myTeacher?.id],
    enabled: !!myTeacher?.id,
    queryFn: async () =>
      (await supabase.from("teacher_classes").select("class_id").eq("teacher_id", myTeacher!.id))
        .data ?? [],
  });
  const myClassIds = new Set(myTeacherClasses.map((r: any) => r.class_id));

  const { data: myTeacherSubjects = [] } = useQuery({
    queryKey: ["my-teacher-subjects", myTeacher?.id],
    enabled: !!myTeacher?.id,
    queryFn: async () =>
      (await supabase.from("teacher_subjects").select("subject_id").eq("teacher_id", myTeacher!.id))
        .data ?? [],
  });
  const mySubjectIds = new Set(myTeacherSubjects.map((r: any) => r.subject_id));

  const { data: myClassSubjects = [] } = useQuery({
    queryKey: ["my-teacher-class-subjects", myTeacher?.id],
    enabled: !!myTeacher?.id,
    queryFn: async () =>
      (
        await supabase
          .from("teacher_class_subjects")
          .select("class_id, subject_id")
          .eq("teacher_id", myTeacher!.id)
      ).data ?? [],
  });
  const mySubjectsByClass = new Map<string, Set<string>>();
  myClassSubjects.forEach((r: any) => {
    if (!mySubjectsByClass.has(r.class_id)) mySubjectsByClass.set(r.class_id, new Set());
    mySubjectsByClass.get(r.class_id)!.add(r.subject_id);
  });
  const allMyClassSubjectIds = new Set<string>();
  myClassSubjects.forEach((r: any) => allMyClassSubjectIds.add(r.subject_id));

  const { data: allClasses = [] } = useQuery({
    queryKey: ["classes"],
    queryFn: async () => (await supabase.from("classes").select("*").order("name")).data ?? [],
  });
  const classById = new Map<string, any>(allClasses.map((c: any) => [c.id, c]));
  const classesYear = allClasses.filter((c: any) => c.year === currentYear);
  const classes = isTeacherOnly
    ? classesYear.filter((c: any) => myClassIds.has(c.id))
    : classesYear;
  const yearClassIds = new Set(classes.map((c: any) => c.id));

  const { data: allStudents = [] } = useQuery({
    queryKey: ["students"],
    queryFn: async () =>
      (await supabase.from("students").select("*, classes(name, year, level)").order("full_name"))
        .data ?? [],
  });

  const { data: allSubjects = [] } = useQuery({
    queryKey: ["subjects"],
    queryFn: async () => (await supabase.from("subjects").select("*").order("name")).data ?? [],
  });
  const subjects = allSubjects;
  const lockedSubjectId =
    isTeacherOnly && allMyClassSubjectIds.size === 1
      ? Array.from(allMyClassSubjectIds)[0]
      : undefined;

  const { data: allGrades = [] } = useQuery({
    queryKey: ["grades"],
    queryFn: async () =>
      (
        await supabase
          .from("grades")
          .select(
            "*, students(full_name, matricule, class_id, classes(name, year, level)), subjects(name, coefficient)",
          )
          .order("created_at", { ascending: false })
      ).data ?? [],
  });
  // La classe et l'année d'une note sont figées à la saisie : un passage de classe
  // ne doit pas déplacer les notes (ni les bulletins) de l'année en cours.
  const gradeClassId = (g: any): string | null => g.class_id ?? g.students?.class_id ?? null;
  const gradeClass = (g: any) => {
    const cid = gradeClassId(g);
    return (cid ? classById.get(cid) : null) ?? g.students?.classes ?? null;
  };
  const gradeYear = (g: any): string | null =>
    g.year ?? gradeClass(g)?.year ?? g.students?.classes?.year ?? null;
  const gradeLevel = (g: any) => gradeClass(g)?.level ?? null;

  const grades = allGrades.filter((g: any) => {
    if (gradeYear(g) !== currentYear) return false;
    if (isTeacherOnly) {
      const cid = gradeClassId(g);
      return !!cid && myClassIds.has(cid);
    }
    return true;
  });

  // Élèves rattachés à l'année en cours : ceux inscrits dans une classe de l'année,
  // plus ceux déjà promus mais qui possèdent des notes sur l'année en cours.
  const gradedStudentIds = new Set(grades.map((g: any) => g.student_id));
  const students = allStudents.filter(
    (s: any) => (s.class_id && yearClassIds.has(s.class_id)) || gradedStudentIds.has(s.id),
  );
  // Classe de l'élève pour l'année en cours (figée par ses notes s'il a été promu).
  const studentYearClassId = (s: any): string | null => {
    if (s.class_id && yearClassIds.has(s.class_id)) return s.class_id;
    const g = grades.find((x: any) => x.student_id === s.id && gradeClassId(x));
    return g ? gradeClassId(g) : (s.class_id ?? null);
  };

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

  const studentsForClass = classId
    ? students.filter((s: any) => studentYearClassId(s) === classId)
    : students;
  const filtered = grades.filter(
    (g: any) =>
      g.term === term &&
      (!classId || gradeClassId(g) === classId) &&
      (!studentId || g.student_id === studentId),
  );

  // Group filtered grades by class for display, then sort each group
  const groupedByClass = filtered.reduce(
    (acc: Record<string, { name: string; rows: any[] }>, g: any) => {
      const cid = gradeClassId(g) ?? "none";
      const cname = gradeClass(g)?.name ?? "Sans classe";
      if (!acc[cid]) acc[cid] = { name: cname, rows: [] };
      acc[cid].rows.push(g);
      return acc;
    },
    {},
  );

  Object.values(groupedByClass).forEach((group) => {
    group.rows.sort((a: any, b: any) => {
      if (sortBy === "coefficient") {
        const ca = getCoef(a.subject_id, gradeLevel(a), a.subjects?.coefficient);
        const cb = getCoef(b.subject_id, gradeLevel(b), b.subjects?.coefficient);
        return cb - ca;
      }
      if (sortBy === "student") {
        return (a.students?.full_name ?? "").localeCompare(b.students?.full_name ?? "");
      }
      return (a.subjects?.name ?? "").localeCompare(b.subjects?.name ?? "");
    });
  });

  // Compute the weighted average for any student in a given term (returns null if no notes)
  const computeStudentAverage = (sid: string, termVal: string): number | null => {
    const student = students.find((s: any) => s.id === sid);
    if (!student) return null;
    // Niveau figé : classe de l'année en cours (issue des notes), pas la classe actuelle.
    const scid = studentYearClassId(student);
    const level = (scid ? classById.get(scid)?.level : null) ?? (student as any).classes?.level;
    const sg = grades.filter((g: any) => g.student_id === sid && g.term === termVal);
    if (sg.length === 0) return null;
    const bySubj: Record<string, { coef: number; rows: any[] }> = {};
    sg.forEach((g: any) => {
      if (!bySubj[g.subject_id])
        bySubj[g.subject_id] = {
          coef: getCoef(g.subject_id, level, g.subjects?.coefficient),
          rows: [],
        };
      bySubj[g.subject_id].rows.push(g);
    });
    const lines = Object.values(bySubj).map((s) => ({ ...s, ...computeSubjectBreakdown(s.rows) }));
    const totalCoef = lines.reduce((a, l) => a + l.coef, 0);
    const totalPts = lines.reduce((a, l) => a + l.moy * l.coef, 0);
    return totalCoef > 0 ? totalPts / totalCoef : null;
  };

  // Compute class ranking + stats for a given class & term
  const computeClassStats = (cid: string, termVal: string) => {
    const classStudents = students.filter((s: any) => studentYearClassId(s) === cid);
    const ranking = classStudents
      .map((s: any) => ({ id: s.id, name: s.full_name, moy: computeStudentAverage(s.id, termVal) }))
      .filter((r) => r.moy !== null) as { id: string; name: string; moy: number }[];
    ranking.sort((a, b) => b.moy - a.moy);
    const moys = ranking.map((r) => r.moy);
    const classAvg = moys.length ? moys.reduce((a, b) => a + b, 0) / moys.length : null;
    const classMax = moys.length ? Math.max(...moys) : null;
    const classMin = moys.length ? Math.min(...moys) : null;
    return { ranking, classAvg, classMax, classMin, total: ranking.length };
  };

  const buildBulletinData = (sid: string) => {
    const student = students.find((s: any) => s.id === sid);
    if (!student) return null;
    const cid = studentYearClassId(student);
    const level = (cid ? classById.get(cid)?.level : null) ?? (student as any).classes?.level;
    const studentGrades = grades.filter((g: any) => g.student_id === sid && g.term === term);
    if (studentGrades.length === 0) return null;
    const bySubj: Record<string, { name: string; coef: number; rows: any[] }> = {};
    studentGrades.forEach((g: any) => {
      if (!bySubj[g.subject_id])
        bySubj[g.subject_id] = {
          name: g.subjects?.name ?? "—",
          coef: getCoef(g.subject_id, level, g.subjects?.coefficient),
          rows: [],
        };
      bySubj[g.subject_id].rows.push(g);
    });
    const lines = Object.values(bySubj).map((s) => {
      const b = computeSubjectBreakdown(s.rows);
      const comment = s.rows
        .map((r: any) => r.comment)
        .filter(Boolean)
        .join(" • ");
      return { ...s, ...b, comment };
    });
    const totalCoef = lines.reduce((a, l) => a + l.coef, 0);
    const totalPts = lines.reduce((a, l) => a + l.moy * l.coef, 0);
    const moyenneNum = totalCoef > 0 ? totalPts / totalCoef : 0;
    const moyenne = moyenneNum.toFixed(2);

    // Class stats & rank (gestion des ex-aequo : classement standard 1, 2, 2, 4...)
    const stats = cid
      ? computeClassStats(cid, term)
      : { ranking: [], classAvg: null, classMax: null, classMin: null, total: 0 };
    const me = stats.ranking.find((r) => r.id === sid);
    const EPS = 1e-9;
    let rankStr = "—";
    if (me && stats.total > 0) {
      const rank = stats.ranking.filter((r) => r.moy > me.moy + EPS).length + 1;
      const tied = stats.ranking.filter((r) => Math.abs(r.moy - me.moy) < EPS).length;
      const suffix = rank === 1 ? "ᵉʳ" : "ᵉ";
      rankStr = `${rank}${suffix}${tied > 1 ? " ex-æquo" : ""} / ${stats.total}`;
    }
    const classAvgStr = stats.classAvg !== null ? `${stats.classAvg.toFixed(2)}/20` : "—";
    const classMaxStr = stats.classMax !== null ? `${stats.classMax.toFixed(2)}/20` : "—";
    const classMinStr = stats.classMin !== null ? `${stats.classMin.toFixed(2)}/20` : "—";
    const appreciation = appreciationFor(tpl, moyenneNum, (student as any).gender);

    const totalCoefStr = totalCoef.toFixed(0);
    const totalPtsStr = totalPts.toFixed(2);

    const columns = [
      "Matière",
      "Coef.",
      ...(tpl.show_dev_compo ? ["Devoir", "Compo"] : []),
      "Moyenne",
      ...(tpl.show_mention ? ["Mention"] : []),
      ...(tpl.show_teacher_comments ? ["Appréciation"] : []),
    ];

    return {
      title: `${tpl.title} — ${term}`,
      student: student.full_name,
      // Classe figée au moment du passage : le bulletin garde la classe d'origine.
      classe: (cid ? classById.get(cid)?.name : null) ?? (student as any).classes?.name ?? "",
      headerRight: `Moyenne : ${moyenne}/20${tpl.show_rank ? ` — Rang : ${rankStr}` : ""}`,
      headerNote: tpl.header_note,
      meta: {
        "Matricule :": (student as any).matricule || String(student.id).slice(0, 8).toUpperCase(),
        "Année scolaire :": currentYear,
        "Trimestre :": term,
        "Niveau :": level ?? "—",
        ...(tpl.show_rank ? { "Effectif classe :": String(stats.total) } : {}),
      },
      columns,
      rows: lines.map((l) => [
        l.name,
        l.coef,
        ...(tpl.show_dev_compo
          ? [
              l.avgDev !== null ? l.avgDev.toFixed(2) : "—",
              l.compo !== null ? l.compo.toFixed(2) : "—",
            ]
          : []),
        l.moy.toFixed(2),
        ...(tpl.show_mention ? [mentionFor(tpl, l.moy)] : []),
        ...(tpl.show_teacher_comments ? [l.comment] : []),
      ]),
      footer: `
        <div style="display:grid;grid-template-columns:repeat(${tpl.show_rank ? 4 : 3},1fr);gap:8px;margin-bottom:10px;font-weight:400">
          <div><div style="font-size:11px;opacity:.75">Total points</div><div style="font-size:14px;font-weight:700">${totalPtsStr}</div></div>
          <div><div style="font-size:11px;opacity:.75">Total coefs</div><div style="font-size:14px;font-weight:700">${totalCoefStr}</div></div>
          <div><div style="font-size:11px;opacity:.75">Moyenne générale</div><div style="font-size:14px;font-weight:700">${moyenne}/20</div></div>
          ${tpl.show_rank ? `<div><div style="font-size:11px;opacity:.75">Rang</div><div style="font-size:14px;font-weight:700">${rankStr}</div></div>` : ""}
        </div>
        ${
          tpl.show_class_stats
            ? `<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:10px;font-weight:400">
          <div><div style="font-size:11px;opacity:.75">Moyenne de la classe</div><div style="font-size:13px;font-weight:600">${classAvgStr}</div></div>
          <div><div style="font-size:11px;opacity:.75">Plus forte moyenne</div><div style="font-size:13px;font-weight:600">${classMaxStr}</div></div>
          <div><div style="font-size:11px;opacity:.75">Plus faible moyenne</div><div style="font-size:13px;font-weight:600">${classMinStr}</div></div>
        </div>`
            : ""
        }
        ${
          tpl.show_general_appreciation
            ? `<div style="border-top:1px solid rgba(0,0,0,.1);padding-top:8px;font-weight:400;text-align:left">
          <div style="font-size:11px;opacity:.75;margin-bottom:2px">Appréciation générale du conseil</div>
          <div style="font-size:13px;font-style:italic">${appreciation}</div>
        </div>`
            : ""
        }
        ${tpl.footer_note ? `<div style="margin-top:8px;font-size:11px;font-weight:400;text-align:left;opacity:.8">${String(tpl.footer_note).replace(/[&<>"']/g, (c: string) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!)}</div>` : ""}
      `,
      format: pdfFormat,
      orientation: pdfOrientation,
      showSignatures: tpl.show_signatures,
      signatureLeftLabel: tpl.signature_left_label,
      signatureRightLabel: tpl.signature_right_label,
    };
  };

  const generateBulletin = (sid: string) => {
    const data = buildBulletinData(sid);
    if (!data) return toast.error("Aucune note pour ce trimestre");
    printBulletin(data);
  };

  const printClassNotes = (cid: string, group: { name: string; rows: any[] }) => {
    if (!group.rows.length) return toast.error("Aucune note à imprimer");
    printBulletin({
      title: `Notes ${term} — ${group.name}`,
      classe: group.name,
      meta: {
        "Année scolaire :": currentYear,
        "Trimestre :": term,
        "Notes :": String(group.rows.length),
      },
      columns: ["Matricule", "Élève", "Matière", "Coef.", "Note", "Mention", "Appréciation"],
      rows: group.rows.map((g: any) => [
        g.students?.matricule ?? "—",
        g.students?.full_name ?? "—",
        g.subjects?.name ?? "—",
        getCoef(g.subject_id, gradeLevel(g), g.subjects?.coefficient),
        `${g.score}/${g.max_score}`,
        mentionFor(tpl, (Number(g.score) / Number(g.max_score)) * 20),
        g.comment ?? "",
      ]),
      format: pdfFormat,
      orientation: pdfOrientation,
    });
  };

  const printAllClassBulletins = (cid: string, className: string) => {
    const list = students.filter((s: any) => studentYearClassId(s) === cid);
    const bulletins = list.map((s: any) => buildBulletinData(s.id)).filter(Boolean) as any[];
    if (!bulletins.length) return toast.error("Aucun bulletin à imprimer pour cette classe");
    printBulletins(`Bulletins ${term} — ${className}`, bulletins, {
      format: pdfFormat,
      orientation: pdfOrientation,
    });
  };

  return (
    <div>
      <PageHeader
        title="Notes & bulletins"
        description={`Année scolaire ${currentYear} — saisissez les notes par trimestre.`}
        action={
          canEdit && (
            <GradeDialog
              students={students}
              subjects={subjects}
              classes={classes}
              lockedSubjectId={lockedSubjectId}
              subjectsByClass={isTeacherOnly ? mySubjectsByClass : undefined}
              onDone={() => qc.invalidateQueries({ queryKey: ["grades"] })}
            />
          )
        }
      />

      <div className="bg-card rounded-2xl border border-border p-4 mb-4 flex flex-wrap gap-3 items-end">
        <div>
          <Label>Trimestre</Label>
          <Select value={term} onValueChange={setTerm}>
            <SelectTrigger className="w-32">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {TERMS.map((t) => (
                <SelectItem key={t} value={t}>
                  {t}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label>Classe</Label>
          <Select
            value={classId || "all"}
            onValueChange={(v) => {
              setClassId(v === "all" ? "" : v);
              setStudentId("");
            }}
          >
            <SelectTrigger className="w-48">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Toutes</SelectItem>
              {classes.map((c: any) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label>Élève</Label>
          <Select
            value={studentId || "all"}
            onValueChange={(v) => setStudentId(v === "all" ? "" : v)}
          >
            <SelectTrigger className="w-64">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Tous</SelectItem>
              {studentsForClass.map((s: any) => (
                <SelectItem key={s.id} value={s.id}>
                  {s.full_name}
                  {` — #${s.matricule || String(s.id).slice(0, 8).toUpperCase()}`}
                  {s.classes?.name ? ` — ${s.classes.name}` : ""}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label>Trier par</Label>
          <Select value={sortBy} onValueChange={(v) => setSortBy(v as any)}>
            <SelectTrigger className="w-44">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="subject">Matière (A→Z)</SelectItem>
              <SelectItem value="coefficient">Coefficient (élevé)</SelectItem>
              <SelectItem value="student">Élève (A→Z)</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label>Format PDF</Label>
          <Select value={pdfFormat} onValueChange={(v) => setPdfFormat(v as any)}>
            <SelectTrigger className="w-24">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="A4">A4</SelectItem>
              <SelectItem value="A5">A5</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label>Orientation</Label>
          <Select value={pdfOrientation} onValueChange={(v) => setPdfOrientation(v as any)}>
            <SelectTrigger className="w-32">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="portrait">Portrait</SelectItem>
              <SelectItem value="landscape">Paysage</SelectItem>
            </SelectContent>
          </Select>
        </div>
        {studentId && (
          <Button variant="secondary" onClick={() => generateBulletin(studentId)}>
            <FileText className="size-4" /> Générer le bulletin
          </Button>
        )}
      </div>

      {filtered.length === 0 ? (
        <div className="bg-card rounded-2xl border border-border text-center py-10 text-muted-foreground text-sm">
          Aucune note pour ce trimestre.
        </div>
      ) : (
        <div className="space-y-4">
          {Object.entries(groupedByClass).map(([cid, group]) => {
            const bySubject: Record<string, { name: string; coef: number; rows: any[] }> = {};
            group.rows.forEach((g: any) => {
              const sid = g.subject_id;
              const lvl = gradeLevel(g);
              if (!bySubject[sid])
                bySubject[sid] = {
                  name: g.subjects?.name ?? "—",
                  coef: getCoef(sid, lvl, g.subjects?.coefficient),
                  rows: [],
                };
              bySubject[sid].rows.push(g);
            });
            const subjectAvgs = Object.values(bySubject).map((s) => {
              const b = computeSubjectBreakdown(s.rows);
              return { name: s.name, coef: s.coef, avg: b.moy, count: s.rows.length };
            });
            const totalCoef = subjectAvgs.reduce((a, s) => a + s.coef, 0);
            const classAvg = totalCoef
              ? subjectAvgs.reduce((a, s) => a + s.avg * s.coef, 0) / totalCoef
              : 0;
            return (
              <div key={cid} className="bg-card rounded-2xl border border-border overflow-hidden">
                <div className="px-4 py-3 border-b bg-muted/30 flex flex-col gap-2">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <div className="font-semibold">{group.name}</div>
                    <div className="flex items-center gap-2">
                      <div className="text-xs text-muted-foreground">
                        {group.rows.length} note{group.rows.length > 1 ? "s" : ""} • Moyenne classe
                        :{" "}
                        <span className="font-semibold text-foreground">
                          {classAvg.toFixed(2)}/20
                        </span>
                      </div>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => printClassNotes(cid, group)}
                      >
                        <FileText className="size-4" /> Imprimer
                      </Button>
                      <Button size="sm" onClick={() => printAllClassBulletins(cid, group.name)}>
                        <FileText className="size-4" /> Tous les bulletins
                      </Button>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {subjectAvgs.map((s) => (
                      <span
                        key={s.name}
                        className="text-xs rounded-md bg-background border border-border px-2 py-1"
                      >
                        <span className="font-medium">{s.name}</span>{" "}
                        <span className="text-muted-foreground">(coef {s.coef})</span> :{" "}
                        <span className="font-semibold">{s.avg.toFixed(2)}/20</span>
                      </span>
                    ))}
                  </div>
                </div>
                <div className="w-full overflow-x-auto">
                  <table className="w-full text-sm min-w-[480px]">
                    <thead>
                      <tr className="text-xs uppercase tracking-wide text-muted-foreground border-b">
                        <th className="text-left font-normal px-4 py-2">Élève</th>
                        <th className="text-left font-normal px-4 py-2">Notes</th>
                        <th className="text-left font-normal px-4 py-2">Moyenne</th>
                        <th className="text-right font-normal px-4 py-2">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(() => {
                        const byStudent: Record<string, { name: string; rows: any[] }> = {};
                        group.rows.forEach((g: any) => {
                          const sid = g.student_id;
                          if (!byStudent[sid])
                            byStudent[sid] = {
                              name: `${g.students?.full_name ?? "—"}${` (#${
                                g.students?.matricule ||
                                String(g.students?.id || "")
                                  .slice(0, 8)
                                  .toUpperCase()
                              })`}`,
                              rows: [],
                            };
                          byStudent[sid].rows.push(g);
                        });
                        const list = Object.entries(byStudent).sort((a, b) =>
                          a[1].name.localeCompare(b[1].name),
                        );
                        return list.map(([sid, st]) => {
                          const subjMap: Record<string, { coef: number; rows: any[] }> = {};
                          st.rows.forEach((g: any) => {
                            const lvl = gradeLevel(g);
                            const c = getCoef(g.subject_id, lvl, g.subjects?.coefficient);
                            if (!subjMap[g.subject_id])
                              subjMap[g.subject_id] = { coef: c, rows: [] };
                            subjMap[g.subject_id].rows.push(g);
                          });
                          const tC = Object.values(subjMap).reduce((a, s) => a + s.coef, 0);
                          const tP = Object.values(subjMap).reduce(
                            (a, s) => a + s.coef * computeSubjectBreakdown(s.rows).moy,
                            0,
                          );
                          const moy = tC ? tP / tC : 0;
                          return (
                            <tr key={sid} className="border-b last:border-0 align-middle">
                              <td className="px-4 py-3 font-medium">{st.name}</td>
                              <td className="px-4 py-3">{st.rows.length}</td>
                              <td className="px-4 py-3 font-semibold">{moy.toFixed(2)}/20</td>
                              <td className="px-4 py-3 text-right whitespace-nowrap">
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => setViewStudentId(sid)}
                                >
                                  Voir les notes
                                </Button>
                              </td>
                            </tr>
                          );
                        });
                      })()}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {editing && (
        <GradeDialog
          students={students}
          subjects={subjects}
          lockedSubjectId={lockedSubjectId}
          classes={classes}
          subjectsByClass={isTeacherOnly ? mySubjectsByClass : undefined}
          editing={editing}
          open={!!editing}
          onOpenChange={(o: boolean) => !o && setEditing(null)}
          onDone={() => {
            qc.invalidateQueries({ queryKey: ["grades"] });
            setEditing(null);
          }}
        />
      )}

      <Dialog open={!!viewStudentId} onOpenChange={(o) => !o && setViewStudentId(null)}>
        <DialogContent className="max-w-2xl">
          {viewStudentId &&
            (() => {
              const st = students.find((s: any) => s.id === viewStudentId);
              const rows = grades.filter(
                (g: any) => g.student_id === viewStudentId && g.term === term,
              );
              // Niveau et classe figés par les notes de l'année (bulletin inchangé après promotion).
              const vcid = st ? studentYearClassId(st) : null;
              const snapshotClass = (vcid ? classById.get(vcid) : null) ?? (st as any)?.classes;
              const lvl = snapshotClass?.level;
              const subjMap: Record<string, { name: string; coef: number; rows: any[] }> = {};
              rows.forEach((g: any) => {
                if (!subjMap[g.subject_id])
                  subjMap[g.subject_id] = {
                    name: g.subjects?.name ?? "—",
                    coef: getCoef(g.subject_id, lvl, g.subjects?.coefficient),
                    rows: [],
                  };
                subjMap[g.subject_id].rows.push(g);
              });
              const subjBreakdown = Object.entries(subjMap).map(([sid, s]) => ({
                sid,
                ...s,
                b: computeSubjectBreakdown(s.rows),
              }));
              const tC = subjBreakdown.reduce((a, s) => a + s.coef, 0);
              const tP = subjBreakdown.reduce((a, s) => a + s.coef * s.b.moy, 0);
              const moy = tC ? tP / tC : 0;
              return (
                <>
                  <DialogHeader>
                    <DialogTitle>
                      {st?.full_name}
                      {` (#${
                        (st as any)?.matricule ||
                        String((st as any)?.id || "")
                          .slice(0, 8)
                          .toUpperCase()
                      })`}{" "}
                      — {term}
                      <div className="text-xs font-normal text-muted-foreground mt-1">
                        {snapshotClass?.name ?? ""} • Moyenne :{" "}
                        <span className="font-semibold text-foreground">{moy.toFixed(2)}/20</span> —{" "}
                        {mentionFor(tpl, moy)}
                      </div>
                    </DialogTitle>
                  </DialogHeader>
                  <div className="overflow-x-auto max-h-[60vh]">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="text-xs uppercase tracking-wide text-muted-foreground border-b">
                          <th className="text-left font-normal px-3 py-2">Matière</th>
                          <th className="text-left font-normal px-3 py-2">Coef.</th>
                          <th className="text-left font-normal px-3 py-2">Devoir</th>
                          <th className="text-left font-normal px-3 py-2">Compo</th>
                          <th className="text-left font-normal px-3 py-2">Moyenne</th>
                          <th className="text-left font-normal px-3 py-2">Mention</th>
                          {canEdit && <th className="text-right font-normal px-3 py-2">Actions</th>}
                        </tr>
                      </thead>
                      <tbody>
                        {subjBreakdown.map((s) => {
                          const devs = s.rows.filter((r: any) => (r.kind ?? "devoir") === "devoir");
                          const comps = s.rows.filter((r: any) => r.kind === "composition");
                          return (
                            <Fragment key={s.sid}>
                              <tr className="border-b last:border-0 bg-muted/20">
                                <td className="px-3 py-2 font-medium">{s.name}</td>
                                <td className="px-3 py-2">{s.coef}</td>
                                <td className="px-3 py-2 whitespace-nowrap">
                                  {s.b.avgDev !== null ? s.b.avgDev.toFixed(2) : "—"}
                                </td>
                                <td className="px-3 py-2 whitespace-nowrap">
                                  {s.b.compo !== null ? s.b.compo.toFixed(2) : "—"}
                                </td>
                                <td className="px-3 py-2 whitespace-nowrap font-semibold">
                                  {s.b.moy.toFixed(2)}/20
                                </td>
                                <td className="px-3 py-2 whitespace-nowrap">
                                  {mentionFor(tpl, s.b.moy)}
                                </td>
                                {canEdit && <td className="px-3 py-2"></td>}
                              </tr>
                              {[...devs, ...comps].map((g: any) => (
                                <tr
                                  key={g.id}
                                  className="border-b last:border-0 text-xs text-muted-foreground"
                                >
                                  <td className="px-3 py-1 pl-6" colSpan={2}>
                                    {g.kind === "composition" ? "Composition" : "Devoir"}
                                    {g.comment ? ` — ${g.comment}` : ""}
                                  </td>
                                  <td className="px-3 py-1" colSpan={3}>
                                    {g.score}/{g.max_score}
                                  </td>
                                  <td className="px-3 py-1"></td>
                                  {canEdit && (
                                    <td className="px-3 py-1 text-right whitespace-nowrap">
                                      <Button
                                        size="icon"
                                        variant="ghost"
                                        onClick={() => {
                                          setEditing(g);
                                          setViewStudentId(null);
                                        }}
                                      >
                                        <Pencil className="size-4" />
                                      </Button>
                                      <Button
                                        size="icon"
                                        variant="ghost"
                                        onClick={() => setGradeToDelete(g)}
                                      >
                                        <Trash2 className="size-4 text-destructive" />
                                      </Button>
                                    </td>
                                  )}
                                </tr>
                              ))}
                            </Fragment>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  <DialogFooter>
                    <Button variant="secondary" onClick={() => generateBulletin(viewStudentId)}>
                      <FileText className="size-4" /> Générer le bulletin
                    </Button>
                  </DialogFooter>
                </>
              );
            })()}
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!gradeToDelete} onOpenChange={(o) => !o && setGradeToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Supprimer cette note ?</AlertDialogTitle>
            <AlertDialogDescription>
              {gradeToDelete && (
                <>
                  Vous êtes sur le point de supprimer la note de{" "}
                  <span className="font-semibold text-foreground">
                    {gradeToDelete.subjects?.name ?? "—"}
                  </span>{" "}
                  ({gradeToDelete.kind === "composition" ? "Composition" : "Devoir"} —{" "}
                  {gradeToDelete.score}/{gradeToDelete.max_score}). Cette action est irréversible.
                </>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Annuler</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={async () => {
                const id = gradeToDelete?.id;
                setGradeToDelete(null);
                if (!id) return;
                const { error } = await supabase.from("grades").delete().eq("id", id);
                if (error) return toast.error(error.message);
                toast.success("Note supprimée");
                qc.invalidateQueries({ queryKey: ["grades"] });
              }}
            >
              Supprimer
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
