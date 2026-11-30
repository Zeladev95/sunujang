import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/FormDialog";
import { useMemo, useState } from "react";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { openAttendanceDocument } from "@/lib/safe-output";
import { Check, X, Clock, FileCheck, Upload } from "lucide-react";

export const Route = createFileRoute("/_app/teacher-attendance")({
  component: TeacherAttendancePage,
});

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

function TeacherAttendancePage() {
  const { hasRole, user } = useAuth();
  const qc = useQueryClient();
  const isAdmin = hasRole("admin");
  const today = new Date().toISOString().slice(0, 10);
  const [date, setDate] = useState(today);
  const [from, setFrom] = useState(today.slice(0, 8) + "01");
  const [to, setTo] = useState(today);

  const { data: teachers = [] } = useQuery({
    queryKey: ["teachers-attendance"],
    queryFn: async () =>
      (
        await supabase
          .from("teachers")
          .select("id, full_name, matricule")
          .eq("is_active", true)
          .order("full_name")
      ).data ?? [],
  });

  const { data: dayRecords = [] } = useQuery({
    queryKey: ["teacher_attendance_day", date],
    queryFn: async () =>
      (await supabase.from("teacher_attendance").select("*").eq("date", date)).data ?? [],
  });

  const { data: rangeRecords = [] } = useQuery({
    queryKey: ["teacher_attendance_range", from, to],
    queryFn: async () =>
      (
        await supabase
          .from("teacher_attendance")
          .select("*")
          .gte("date", from)
          .lte("date", to)
          .order("date", { ascending: false })
      ).data ?? [],
  });

  const byTeacher = useMemo(
    () => Object.fromEntries(dayRecords.map((r: any) => [r.teacher_id, r])),
    [dayRecords],
  );
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["teacher_attendance_day"] });
    qc.invalidateQueries({ queryKey: ["teacher_attendance_range"] });
  };

  const setStatus = async (teacherId: string, status: string) => {
    if (!isAdmin) return;
    const existing = byTeacher[teacherId];
    if (existing) {
      const { error } = await supabase
        .from("teacher_attendance")
        .update({ status })
        .eq("id", existing.id);
      if (error) return toast.error(error.message);
    } else {
      const { error } = await supabase.from("teacher_attendance").insert({
        teacher_id: teacherId,
        date,
        status,
        recorded_by: user?.id ?? null,
      });
      if (error) return toast.error(error.message);
    }
    refresh();
  };

  const setMinutesLate = async (id: string, minutes: number) => {
    const { error } = await supabase
      .from("teacher_attendance")
      .update({ minutes_late: minutes })
      .eq("id", id);
    if (error) toast.error(error.message);
    else refresh();
  };

  const setReason = async (id: string, reason: string) => {
    const { error } = await supabase.from("teacher_attendance").update({ reason }).eq("id", id);
    if (error) toast.error(error.message);
    else refresh();
  };

  const setJustified = async (id: string, justified: boolean) => {
    const { error } = await supabase.from("teacher_attendance").update({ justified }).eq("id", id);
    if (error) toast.error(error.message);
    else refresh();
  };

  const uploadJustification = async (rowId: string, teacherId: string, file: File) => {
    if (file.size > 5 * 1024 * 1024) return toast.error("Fichier > 5 Mo");
    const path = `teachers/${teacherId}/${Date.now()}-${file.name.replace(/\s+/g, "_")}`;
    const { error: upErr } = await supabase.storage.from("attendance-docs").upload(path, file);
    if (upErr) return toast.error(upErr.message);
    await supabase
      .from("teacher_attendance")
      .update({ justification_doc_url: path, justified: true })
      .eq("id", rowId);
    toast.success("Justificatif joint");
    refresh();
  };

  // Stats over range
  const stats = useMemo(() => {
    const s: Record<string, { present: number; absent: number; late: number; excused: number }> =
      {};
    for (const r of rangeRecords as any[]) {
      const t = r.teacher_id;
      if (!s[t]) s[t] = { present: 0, absent: 0, late: 0, excused: 0 };
      s[t][r.status as keyof (typeof s)[string]]++;
    }
    return s;
  }, [rangeRecords]);

  return (
    <div>
      <PageHeader
        title="Présence des enseignants"
        description="Pointage quotidien : présence, absence, retard."
      />

      <div className="bg-card rounded-2xl border border-border p-4 mb-4 flex items-end gap-3 flex-wrap">
        <div>
          <Label>Date du pointage</Label>
          <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
      </div>

      <div className="bg-card rounded-2xl border border-border overflow-hidden mb-6">
        {teachers.length === 0 ? (
          <div className="text-center py-10 text-muted-foreground text-sm">
            Aucun enseignant actif.
          </div>
        ) : (
          (teachers as any[]).map((t) => {
            const r = byTeacher[t.id];
            return (
              <div
                key={t.id}
                className="border-b last:border-0 p-3 flex flex-col md:flex-row md:items-center gap-2"
              >
                <div className="flex-1 min-w-0">
                  <div className="font-medium truncate">
                    {t.full_name}
                    {t.matricule && (
                      <span className="ml-2 text-xs text-muted-foreground font-mono">
                        #{t.matricule}
                      </span>
                    )}
                  </div>
                  {r && (
                    <div className="flex items-center gap-2 mt-1 text-xs flex-wrap">
                      <span className={`px-2 py-0.5 rounded ${STATUS_COLOR[r.status]}`}>
                        {STATUS_LABEL[r.status]}
                      </span>
                      {r.status === "late" && (
                        <Input
                          type="number"
                          min={0}
                          className="h-6 w-20 text-xs"
                          value={r.minutes_late ?? 0}
                          onChange={(e) => setMinutesLate(r.id, Number(e.target.value))}
                          placeholder="min"
                          disabled={!isAdmin}
                        />
                      )}
                      {(r.status === "absent" || r.status === "late") && (
                        <Input
                          className="h-6 text-xs flex-1 min-w-[140px]"
                          defaultValue={r.reason ?? ""}
                          onBlur={(e) => {
                            if (e.target.value !== (r.reason ?? ""))
                              setReason(r.id, e.target.value);
                          }}
                          placeholder="Motif"
                          disabled={!isAdmin}
                        />
                      )}
                      {r.justified && (
                        <span className="text-green-700 dark:text-green-400 flex items-center gap-1">
                          <FileCheck className="size-3" /> Justifié
                        </span>
                      )}
                      {r.justification_doc_url && (
                        <button
                          type="button"
                          onClick={() =>
                            openAttendanceDocument(r.justification_doc_url).catch((e) =>
                              toast.error(e.message),
                            )
                          }
                          className="underline text-primary"
                        >
                          Pièce
                        </button>
                      )}
                    </div>
                  )}
                </div>
                {isAdmin && (
                  <div className="flex flex-wrap gap-1">
                    <Button
                      size="sm"
                      variant={r?.status === "present" ? "default" : "outline"}
                      onClick={() => setStatus(t.id, "present")}
                    >
                      <Check className="size-3" /> P
                    </Button>
                    <Button
                      size="sm"
                      variant={r?.status === "absent" ? "default" : "outline"}
                      onClick={() => setStatus(t.id, "absent")}
                    >
                      <X className="size-3" /> A
                    </Button>
                    <Button
                      size="sm"
                      variant={r?.status === "late" ? "default" : "outline"}
                      onClick={() => setStatus(t.id, "late")}
                    >
                      <Clock className="size-3" /> R
                    </Button>
                    <Button
                      size="sm"
                      variant={r?.status === "excused" ? "default" : "outline"}
                      onClick={() => setStatus(t.id, "excused")}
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
                              if (f) uploadJustification(r.id, t.id, f);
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
          })
        )}
      </div>

      <PageHeader title="Statistiques" description="Synthèse sur une période." />
      <div className="bg-card rounded-2xl border border-border p-4 mb-4 flex items-end gap-3 flex-wrap">
        <div>
          <Label>Du</Label>
          <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </div>
        <div>
          <Label>Au</Label>
          <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </div>
      </div>
      <div className="bg-card rounded-2xl border border-border overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-secondary/50">
            <tr>
              <th className="text-left p-3">Enseignant</th>
              <th className="p-3">Présences</th>
              <th className="p-3">Absences</th>
              <th className="p-3">Retards</th>
              <th className="p-3">Excusés</th>
            </tr>
          </thead>
          <tbody>
            {(teachers as any[]).map((t) => {
              const s = stats[t.id] ?? { present: 0, absent: 0, late: 0, excused: 0 };
              return (
                <tr key={t.id} className="border-t border-border">
                  <td className="p-3 font-medium">{t.full_name}</td>
                  <td className="p-3 text-center">{s.present}</td>
                  <td className="p-3 text-center">{s.absent}</td>
                  <td className="p-3 text-center">{s.late}</td>
                  <td className="p-3 text-center">{s.excused}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
