import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";

export function TeacherClassesDialog({
  teacher,
  open,
  onOpenChange,
  canEdit,
}: {
  teacher: { id: string; full_name: string };
  open: boolean;
  onOpenChange: (o: boolean) => void;
  canEdit: boolean;
}) {
  const qc = useQueryClient();

  const { data: classes = [] } = useQuery({
    queryKey: ["classes-all"],
    queryFn: async () =>
      (await supabase.from("classes").select("id,name,year,level").order("name")).data ?? [],
  });

  const { data: subjects = [] } = useQuery({
    queryKey: ["subjects-all"],
    queryFn: async () =>
      (await supabase.from("subjects").select("id,name").order("name")).data ?? [],
  });

  const { data: assignedClasses = [] } = useQuery({
    queryKey: ["teacher_classes", teacher.id],
    queryFn: async () =>
      (await supabase.from("teacher_classes").select("class_id").eq("teacher_id", teacher.id))
        .data ?? [],
  });
  const assignedClassSet = new Set(assignedClasses.map((a: any) => a.class_id));

  const { data: classSubjects = [] } = useQuery({
    queryKey: ["teacher_class_subjects", teacher.id],
    queryFn: async () =>
      (
        await supabase
          .from("teacher_class_subjects")
          .select("class_id, subject_id")
          .eq("teacher_id", teacher.id)
      ).data ?? [],
  });

  const subjectsByClass = new Map<string, Set<string>>();
  classSubjects.forEach((r: any) => {
    if (!subjectsByClass.has(r.class_id)) subjectsByClass.set(r.class_id, new Set());
    subjectsByClass.get(r.class_id)!.add(r.subject_id);
  });

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["teacher_classes", teacher.id] });
    qc.invalidateQueries({ queryKey: ["teacher_classes_all"] });
    qc.invalidateQueries({ queryKey: ["teacher_class_subjects", teacher.id] });
    qc.invalidateQueries({ queryKey: ["teacher_class_subjects_all"] });
  };

  const toggleClass = async (classId: string, checked: boolean) => {
    if (checked) {
      const { error } = await supabase
        .from("teacher_classes")
        .insert({ teacher_id: teacher.id, class_id: classId });
      if (error) return toast.error(error.message);
    } else {
      await supabase
        .from("teacher_class_subjects")
        .delete()
        .eq("teacher_id", teacher.id)
        .eq("class_id", classId);
      const { error } = await supabase
        .from("teacher_classes")
        .delete()
        .eq("teacher_id", teacher.id)
        .eq("class_id", classId);
      if (error) return toast.error(error.message);
    }
    invalidate();
  };

  const toggleSubject = async (classId: string, subjectId: string, checked: boolean) => {
    if (checked) {
      const { error } = await supabase
        .from("teacher_class_subjects")
        .insert({ teacher_id: teacher.id, class_id: classId, subject_id: subjectId });
      if (error) return toast.error(error.message);
    } else {
      const { error } = await supabase
        .from("teacher_class_subjects")
        .delete()
        .eq("teacher_id", teacher.id)
        .eq("class_id", classId)
        .eq("subject_id", subjectId);
      if (error) return toast.error(error.message);
    }
    invalidate();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Classes & matières de {teacher.full_name}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3 max-h-[70vh] overflow-auto pr-1">
          {classes.length === 0 && (
            <p className="text-sm text-muted-foreground">Aucune classe disponible.</p>
          )}
          {classes.map((c: any) => {
            const isAssigned = assignedClassSet.has(c.id);
            const subSet = subjectsByClass.get(c.id) ?? new Set<string>();
            return (
              <div key={c.id} className="rounded-xl border border-border p-3">
                <div className="flex items-center gap-2">
                  <Checkbox
                    id={`cls-${c.id}`}
                    checked={isAssigned}
                    disabled={!canEdit}
                    onCheckedChange={(v) => toggleClass(c.id, !!v)}
                  />
                  <Label htmlFor={`cls-${c.id}`} className="cursor-pointer font-medium">
                    {c.name} {c.level ? `· ${c.level}` : ""}{" "}
                    <span className="text-muted-foreground font-normal">({c.year})</span>
                  </Label>
                  {isAssigned && subSet.size > 0 && (
                    <Badge variant="secondary" className="ml-auto">
                      {subSet.size} matière{subSet.size > 1 ? "s" : ""}
                    </Badge>
                  )}
                </div>
                {isAssigned && (
                  <div className="mt-3 pl-6 grid grid-cols-2 gap-1.5">
                    {subjects.length === 0 && (
                      <p className="text-xs text-muted-foreground col-span-2">
                        Aucune matière disponible.
                      </p>
                    )}
                    {subjects.map((s: any) => (
                      <div key={s.id} className="flex items-center gap-2">
                        <Checkbox
                          id={`cs-${c.id}-${s.id}`}
                          checked={subSet.has(s.id)}
                          disabled={!canEdit}
                          onCheckedChange={(v) => toggleSubject(c.id, s.id, !!v)}
                        />
                        <Label htmlFor={`cs-${c.id}-${s.id}`} className="cursor-pointer text-sm">
                          {s.name}
                        </Label>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </DialogContent>
    </Dialog>
  );
}
