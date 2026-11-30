import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/FormDialog";
import { useEffect, useMemo, useState } from "react";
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
import { toast } from "sonner";
import { Check, X, Clock, FileCheck, Upload, Mail } from "lucide-react";
import { sendParentNotifications } from "@/lib/notifications.functions";
import { notificationAccepted } from "@/lib/notification-outcome";
import { Pager } from "@/components/Pager";

export const Route = createFileRoute("/_app/attendance")({ component: AttendancePage });

const STATUS_LABEL: Record<string, string> = {
  present: "Présent",
  absent: "Absent",
  late: "Retard",
  excused: "Excusé",
};
const STATUS_COLOR: Record<string, string> = {
  present: "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300",
  absent: "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300",
  late: "bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300",
  excused: "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300",
};

function AttendancePage() {
  const { hasRole } = useAuth();
  const isParent = hasRole("parent") && !hasRole("admin") && !hasRole("teacher");
  if (isParent) return <ParentAttendanceView />;
  return <StaffAttendanceView />;
}

function StaffAttendanceView() {
  const { hasRole, user } = useAuth();
  const qc = useQueryClient();
  const isAdmin = hasRole("admin");
  const isTeacher = hasRole("teacher");
  const canEdit = isAdmin || isTeacher;
  const today = new Date().toISOString().slice(0, 10);
  const [classId, setClassId] = useState("");
  const [date, setDate] = useState(today);
  const [subjectId, setSubjectId] = useState<string>("");
  const notifyFn = useServerFn(sendParentNotifications);

  const { data: classes = [] } = useQuery({
    queryKey: ["classes"],
    queryFn: async () => (await supabase.from("classes").select("*").order("name")).data ?? [],
  });
  const { data: subjects = [] } = useQuery({
    queryKey: ["subjects"],
    queryFn: async () => (await supabase.from("subjects").select("*").order("name")).data ?? [],
  });
  const { data: students = [] } = useQuery({
    queryKey: ["students-for-attendance", classId],
    enabled: !!classId,
    queryFn: async () =>
      (
        await supabase
          .from("students")
          .select("id, full_name, matricule, parent_email, gender")
          .eq("class_id", classId)
          .eq("status", "actif")
          .order("full_name")
      ).data ?? [],
  });
  const { data: existing = [] } = useQuery({
    queryKey: ["attendance", classId, date, subjectId],
    enabled: !!classId,
    queryFn: async () => {
      let q = supabase
        .from("attendance_records")
        .select("*")
        .eq("class_id", classId)
        .eq("date", date);
      if (subjectId) q = q.eq("subject_id", subjectId);
      else q = q.is("subject_id", null);
      return (await q).data ?? [];
    },
  });

  const byStudent = useMemo(
    () => Object.fromEntries(existing.map((r: any) => [r.student_id, r])),
    [existing],
  );
  const refresh = () => qc.invalidateQueries({ queryKey: ["attendance"] });

  const setStatus = async (studentId: string, status: string) => {
    const existingRow = byStudent[studentId];
    const payload: any = {
      student_id: studentId,
      class_id: classId,
      date,
      subject_id: subjectId || null,
      status,
      recorded_by: user?.id ?? null,
    };
    const res = existingRow
      ? await supabase.from("attendance_records").update({ status }).eq("id", existingRow.id)
      : await supabase.from("attendance_records").insert(payload);
    if (res.error) toast.error(res.error.message);
    else refresh();
  };

  const setJustified = async (id: string, justified: boolean, reason?: string) => {
    const u: any = { justified };
    if (reason !== undefined) u.reason = reason;
    const { error } = await supabase.from("attendance_records").update(u).eq("id", id);
    if (error) toast.error(error.message);
    else refresh();
  };

  const uploadJustification = async (rowId: string, studentId: string, file: File) => {
    if (file.size > 5 * 1024 * 1024) return toast.error("Fichier > 5 Mo");
    const path = `${studentId}/${Date.now()}-${file.name.replace(/\s+/g, "_")}`;
    const { error: upErr } = await supabase.storage.from("attendance-docs").upload(path, file);
    if (upErr) return toast.error(upErr.message);
    await supabase
      .from("attendance_records")
      .update({ justification_doc_url: path, justified: true })
      .eq("id", rowId);
    toast.success("Justificatif joint");
    refresh();
  };

  const markAllPresent = async () => {
    const missing = (students as any[]).filter((s) => !byStudent[s.id]);
    if (!missing.length) return toast.info("Tous les élèves sont déjà marqués");
    const payload = missing.map((s) => ({
      student_id: s.id,
      class_id: classId,
      date,
      subject_id: subjectId || null,
      status: "present",
      recorded_by: user?.id ?? null,
    }));
    const { error } = await supabase.from("attendance_records").insert(payload);
    if (error) return toast.error(error.message);
    toast.success(`${missing.length} élève(s) marqué(s) présent(s)`);
    refresh();
  };

  const notifyAbsentees = async () => {
    const absentees = (existing as any[]).filter(
      (r) => (r.status === "absent" || r.status === "late") && !r.notified_at,
    );
    if (!absentees.length) return toast.error("Aucune absence à notifier");
    const studentMap = Object.fromEntries((students as any[]).map((s) => [s.id, s]));
    const className = (classes as any[]).find((c) => c.id === classId)?.name ?? "";
    const subjName = (subjects as any[]).find((s) => s.id === subjectId)?.name;
    let count = 0;
    let failedCount = 0;
    for (const r of absentees) {
      const stu = studentMap[r.student_id];
      if (!stu?.parent_email) continue;
      const isF = stu.gender === "F" || stu.gender === "female";
      const verb =
        r.status === "absent"
          ? `a été ${isF ? "absente" : "absent"}`
          : `est ${isF ? "arrivée en retard" : "arrivé en retard"}`;
      const html = `
        <h2>Notification d'${r.status === "absent" ? "absence" : "retard"}</h2>
        <p>Bonjour,</p>
        <p>Votre enfant <strong>${stu.full_name}</strong> ${verb} le <strong>${date}</strong>${subjName ? ` (cours de ${subjName})` : ""} en classe de <strong>${className}</strong>.</p>
        <p>Merci de fournir un justificatif si nécessaire.</p>
        <hr/><p style="font-size:12px;color:#666">Notification automatique de votre établissement.</p>
      `;
      try {
        const result = await notifyFn({
          data: {
            recipients: [stu.parent_email],
            subject: `[École] ${r.status === "absent" ? "Absence" : "Retard"} de ${stu.full_name}`,
            html,
            label: "attendance_alert",
          },
        });
        if (!notificationAccepted(result)) {
          failedCount++;
          continue;
        }
        await supabase
          .from("attendance_records")
          .update({ notified_at: new Date().toISOString() })
          .eq("id", r.id);
        count++;
      } catch (e) {
        failedCount++;
      }
    }
    if (failedCount > 0)
      toast.warning(
        `${count} parent(s) notifié(s), ${failedCount} envoi(s) échoué(s). Les absences non notifiées restent à envoyer.`,
      );
    else if (count > 0) toast.success(`${count} parent(s) notifié(s)`);
    else toast.error("Aucun message envoyé. Vérifiez les adresses des parents.");
    refresh();
  };

  return (
    <div>
      <PageHeader title="Absences & retards" description="Appel quotidien et alertes parents." />
      <div className="bg-card rounded-2xl border border-border p-4 mb-4 grid grid-cols-1 md:grid-cols-4 gap-3">
        <div>
          <Label>Classe</Label>
          <Select value={classId} onValueChange={setClassId}>
            <SelectTrigger>
              <SelectValue placeholder="Choisir" />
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
        <div>
          <Label>Date</Label>
          <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
        <div>
          <Label>Matière (optionnel)</Label>
          <Select
            value={subjectId || "__none__"}
            onValueChange={(v) => setSubjectId(v === "__none__" ? "" : v)}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__none__">Journée entière</SelectItem>
              {subjects.map((s: any) => (
                <SelectItem key={s.id} value={s.id}>
                  {s.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex items-end gap-2">
          {canEdit && classId && (
            <>
              <Button onClick={markAllPresent} variant="outline" className="flex-1">
                <Check className="size-4" /> Tout présent
              </Button>
              <Button onClick={notifyAbsentees} variant="outline" className="flex-1">
                <Mail className="size-4" /> Notifier
              </Button>
            </>
          )}
        </div>
      </div>

      {!classId ? (
        <div className="bg-card rounded-2xl border border-border text-center py-10 text-muted-foreground text-sm">
          Sélectionnez une classe pour faire l'appel.
        </div>
      ) : students.length === 0 ? (
        <div className="bg-card rounded-2xl border border-border text-center py-10 text-muted-foreground text-sm">
          Aucun élève actif dans cette classe.
        </div>
      ) : (
        <div className="bg-card rounded-2xl border border-border overflow-hidden">
          {students.map((s: any) => {
            const r = byStudent[s.id];
            return (
              <div
                key={s.id}
                className="border-b last:border-0 p-3 flex flex-col md:flex-row md:items-center gap-2"
              >
                <div className="flex-1 min-w-0">
                  <div className="font-medium truncate">
                    {s.full_name}
                    <span className="ml-2 text-xs text-muted-foreground font-mono">
                      #{s.matricule || String(s.id).slice(0, 8).toUpperCase()}
                    </span>
                  </div>
                  {r && (
                    <div className="flex items-center gap-2 mt-1 text-xs">
                      <span className={`px-2 py-0.5 rounded ${STATUS_COLOR[r.status]}`}>
                        {STATUS_LABEL[r.status]}
                      </span>
                      {r.justified && (
                        <span className="text-green-700 dark:text-green-400 flex items-center gap-1">
                          <FileCheck className="size-3" /> Justifié
                        </span>
                      )}
                      {r.notified_at && <span className="text-muted-foreground">Notifié</span>}
                    </div>
                  )}
                </div>
                {canEdit && (
                  <div className="flex flex-wrap gap-1">
                    <Button
                      size="sm"
                      variant={r?.status === "present" ? "default" : "outline"}
                      onClick={() => setStatus(s.id, "present")}
                    >
                      <Check className="size-3" /> P
                    </Button>
                    <Button
                      size="sm"
                      variant={r?.status === "absent" ? "default" : "outline"}
                      onClick={() => setStatus(s.id, "absent")}
                    >
                      <X className="size-3" /> A
                    </Button>
                    <Button
                      size="sm"
                      variant={r?.status === "late" ? "default" : "outline"}
                      onClick={() => setStatus(s.id, "late")}
                    >
                      <Clock className="size-3" /> R
                    </Button>
                    <Button
                      size="sm"
                      variant={r?.status === "excused" ? "default" : "outline"}
                      onClick={() => setStatus(s.id, "excused")}
                    >
                      Exc.
                    </Button>
                    {r && (r.status === "absent" || r.status === "late") && (
                      <>
                        <Button
                          size="sm"
                          variant={r.justified ? "default" : "outline"}
                          onClick={() => setJustified(r.id, !r.justified)}
                        >
                          <FileCheck className="size-3" /> {r.justified ? "Justifié" : "Justifier"}
                        </Button>
                        <label className="inline-flex">
                          <input
                            type="file"
                            className="hidden"
                            accept="image/*,application/pdf"
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              if (f) uploadJustification(r.id, s.id, f);
                            }}
                          />
                          <span className="inline-flex items-center gap-1 text-xs px-3 py-1.5 rounded-md border cursor-pointer hover:bg-secondary">
                            <Upload className="size-3" /> Pièce
                          </span>
                        </label>
                      </>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function ParentAttendanceView() {
  const { user } = useAuth();
  const today = new Date().toISOString().slice(0, 10);
  const monthAgo = new Date(Date.now() - 60 * 86400000).toISOString().slice(0, 10);
  const [from, setFrom] = useState(monthAgo);
  const [to, setTo] = useState(today);
  const [studentId, setStudentId] = useState<string>("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const { data: children = [] } = useQuery({
    queryKey: ["parent-children", user?.id],
    enabled: !!user?.id,
    queryFn: async () =>
      (
        await supabase
          .from("students")
          .select("id, full_name, class_id, classes(name)")
          .eq("parent_user_id", user!.id)
          .order("full_name")
      ).data ?? [],
  });

  const { data: subjects = [] } = useQuery({
    queryKey: ["subjects"],
    queryFn: async () => (await supabase.from("subjects").select("id, name")).data ?? [],
  });

  const studentIds = (children as any[]).map((c) => c.id);
  const { data: records = [] } = useQuery({
    queryKey: ["parent-attendance", studentIds.join(","), from, to, studentId],
    enabled: studentIds.length > 0,
    queryFn: async () => {
      let q = supabase
        .from("attendance_records")
        .select("*")
        .in("status", ["absent", "late", "excused"])
        .gte("date", from)
        .lte("date", to)
        .order("date", { ascending: false });
      q = studentId ? q.eq("student_id", studentId) : q.in("student_id", studentIds);
      return (await q).data ?? [];
    },
  });

  const childMap = Object.fromEntries((children as any[]).map((c) => [c.id, c]));
  const subjectMap = Object.fromEntries((subjects as any[]).map((s) => [s.id, s.name]));

  const grouped = useMemo(() => {
    const map: Record<string, any[]> = {};
    for (const r of records as any[]) {
      (map[r.date] ||= []).push(r);
    }
    return Object.entries(map).sort(([a], [b]) => (a < b ? 1 : -1));
  }, [records]);

  const total = grouped.length;
  const pageStart = (page - 1) * pageSize;
  const pageGroups = grouped.slice(pageStart, pageStart + pageSize);

  useEffect(() => {
    setPage(1);
  }, [from, to, studentId, pageSize]);

  return (
    <div>
      <PageHeader
        title="Absences & retards de mes enfants"
        description="Historique classé par date."
      />
      <div className="bg-card rounded-2xl border border-border p-4 mb-4 grid grid-cols-1 md:grid-cols-3 gap-3">
        <div>
          <Label>Enfant</Label>
          <Select
            value={studentId || "__all__"}
            onValueChange={(v) => setStudentId(v === "__all__" ? "" : v)}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__all__">Tous mes enfants</SelectItem>
              {(children as any[]).map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.full_name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label>Du</Label>
          <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </div>
        <div>
          <Label>Au</Label>
          <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </div>
      </div>

      {children.length === 0 ? (
        <div className="bg-card rounded-2xl border border-border text-center py-10 text-muted-foreground text-sm">
          Aucun enfant rattaché à votre compte.
        </div>
      ) : grouped.length === 0 ? (
        <div className="bg-card rounded-2xl border border-border text-center py-10 text-muted-foreground text-sm">
          Aucune absence ni retard sur la période.
        </div>
      ) : (
        <div className="space-y-3">
          {pageGroups.map(([date, rows]) => (
            <div key={date} className="bg-card rounded-2xl border border-border overflow-hidden">
              <div className="px-4 py-2 bg-secondary/40 font-semibold text-sm">
                {new Date(date).toLocaleDateString("fr-FR", {
                  weekday: "long",
                  year: "numeric",
                  month: "long",
                  day: "numeric",
                })}
              </div>
              {rows.map((r: any) => {
                const child = childMap[r.student_id];
                return (
                  <div
                    key={r.id}
                    className="border-t p-3 flex flex-wrap items-center gap-2 text-sm"
                  >
                    <span className="font-medium">{child?.full_name ?? "—"}</span>
                    <span className={`px-2 py-0.5 rounded text-xs ${STATUS_COLOR[r.status]}`}>
                      {STATUS_LABEL[r.status]}
                    </span>
                    {r.subject_id && (
                      <span className="text-xs text-muted-foreground">
                        {subjectMap[r.subject_id] ?? "Cours"}
                      </span>
                    )}
                    {r.justified && (
                      <span className="text-xs text-green-700 dark:text-green-400 flex items-center gap-1">
                        <FileCheck className="size-3" /> Justifié
                      </span>
                    )}
                    {r.reason && (
                      <span className="text-xs text-muted-foreground italic">— {r.reason}</span>
                    )}
                  </div>
                );
              })}
            </div>
          ))}
          <div className="bg-card rounded-2xl border border-border overflow-hidden">
            <Pager
              page={page}
              pageSize={pageSize}
              total={total}
              onPageChange={setPage}
              onPageSizeChange={setPageSize}
            />
          </div>
        </div>
      )}
    </div>
  );
}
