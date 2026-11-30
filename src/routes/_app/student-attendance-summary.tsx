import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/FormDialog";
import { useMemo, useState } from "react";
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export const Route = createFileRoute("/_app/student-attendance-summary")({
  component: SummaryPage,
});

function SummaryPage() {
  const today = new Date().toISOString().slice(0, 10);
  const monthAgo = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
  const [classId, setClassId] = useState("");
  const [from, setFrom] = useState(monthAgo);
  const [to, setTo] = useState(today);

  const { data: classes = [] } = useQuery({
    queryKey: ["classes"],
    queryFn: async () => (await supabase.from("classes").select("*").order("name")).data ?? [],
  });

  const { data: students = [] } = useQuery({
    queryKey: ["students-summary", classId],
    enabled: !!classId,
    queryFn: async () =>
      (
        await supabase
          .from("students")
          .select("id, full_name, matricule")
          .eq("class_id", classId)
          .eq("status", "actif")
          .order("full_name")
      ).data ?? [],
  });

  const { data: records = [] } = useQuery({
    queryKey: ["attendance-summary", classId, from, to],
    enabled: !!classId,
    queryFn: async () =>
      (
        await supabase
          .from("attendance_records")
          .select("student_id, status, justified, date")
          .eq("class_id", classId)
          .gte("date", from)
          .lte("date", to)
      ).data ?? [],
  });

  const stats = useMemo(() => {
    const map: Record<
      string,
      { present: number; absent: number; late: number; excused: number; justified: number }
    > = {};
    for (const s of students as any[]) {
      map[s.id] = { present: 0, absent: 0, late: 0, excused: 0, justified: 0 };
    }
    for (const r of records as any[]) {
      const m = map[r.student_id];
      if (!m) continue;
      if (r.status === "present") m.present++;
      else if (r.status === "absent") m.absent++;
      else if (r.status === "late") m.late++;
      else if (r.status === "excused") m.excused++;
      if (r.justified) m.justified++;
    }
    return map;
  }, [students, records]);

  const totals = useMemo(() => {
    const t = { present: 0, absent: 0, late: 0, excused: 0 };
    for (const id in stats) {
      t.present += stats[id].present;
      t.absent += stats[id].absent;
      t.late += stats[id].late;
      t.excused += stats[id].excused;
    }
    return t;
  }, [stats]);

  return (
    <div>
      <PageHeader
        title="Présence des élèves par classe"
        description="Bilan de présence, absences et retards sur une période."
      />
      <div className="bg-card rounded-2xl border border-border p-4 mb-4 grid grid-cols-1 md:grid-cols-3 gap-3">
        <div>
          <Label>Classe</Label>
          <Select value={classId} onValueChange={setClassId}>
            <SelectTrigger>
              <SelectValue placeholder="Choisir" />
            </SelectTrigger>
            <SelectContent>
              {(classes as any[]).map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.name}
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

      {!classId ? (
        <div className="bg-card rounded-2xl border border-border text-center py-10 text-muted-foreground text-sm">
          Sélectionnez une classe.
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
            <StatCard label="Présents" value={totals.present} color="text-green-600" />
            <StatCard label="Absents" value={totals.absent} color="text-red-600" />
            <StatCard label="Retards" value={totals.late} color="text-amber-600" />
            <StatCard label="Excusés" value={totals.excused} color="text-blue-600" />
          </div>
          <div className="bg-card rounded-2xl border border-border overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Élève</TableHead>
                  <TableHead className="text-right">Présents</TableHead>
                  <TableHead className="text-right">Absents</TableHead>
                  <TableHead className="text-right">Retards</TableHead>
                  <TableHead className="text-right">Excusés</TableHead>
                  <TableHead className="text-right">Justifiés</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(students as any[]).map((s) => {
                  const st = stats[s.id] ?? {
                    present: 0,
                    absent: 0,
                    late: 0,
                    excused: 0,
                    justified: 0,
                  };
                  return (
                    <TableRow key={s.id}>
                      <TableCell>
                        <div className="font-medium">{s.full_name}</div>
                        {s.matricule && (
                          <div className="text-xs text-muted-foreground font-mono">
                            #{s.matricule}
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="text-right text-green-600">{st.present}</TableCell>
                      <TableCell className="text-right text-red-600">{st.absent}</TableCell>
                      <TableCell className="text-right text-amber-600">{st.late}</TableCell>
                      <TableCell className="text-right text-blue-600">{st.excused}</TableCell>
                      <TableCell className="text-right">{st.justified}</TableCell>
                    </TableRow>
                  );
                })}
                {students.length === 0 && (
                  <TableRow>
                    <TableCell
                      colSpan={6}
                      className="text-center text-muted-foreground py-8 text-sm"
                    >
                      Aucun élève actif.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </>
      )}
    </div>
  );
}

function StatCard({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div className="bg-card rounded-2xl border border-border p-4">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className={`text-2xl font-bold ${color}`}>{value}</p>
    </div>
  );
}
