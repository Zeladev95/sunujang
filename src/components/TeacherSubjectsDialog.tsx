import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";

export function TeacherSubjectsDialog({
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

  const { data: subjects = [] } = useQuery({
    queryKey: ["subjects-all"],
    queryFn: async () =>
      (await supabase.from("subjects").select("id,name").order("name")).data ?? [],
  });

  const { data: assigned = [] } = useQuery({
    queryKey: ["teacher_subjects", teacher.id],
    queryFn: async () =>
      (await supabase.from("teacher_subjects").select("subject_id").eq("teacher_id", teacher.id))
        .data ?? [],
  });

  const assignedSet = new Set(assigned.map((a: any) => a.subject_id));

  const toggle = async (subjectId: string, checked: boolean) => {
    if (checked) {
      const { error } = await supabase
        .from("teacher_subjects")
        .insert({ teacher_id: teacher.id, subject_id: subjectId });
      if (error) return toast.error(error.message);
    } else {
      const { error } = await supabase
        .from("teacher_subjects")
        .delete()
        .eq("teacher_id", teacher.id)
        .eq("subject_id", subjectId);
      if (error) return toast.error(error.message);
    }
    qc.invalidateQueries({ queryKey: ["teacher_subjects", teacher.id] });
    qc.invalidateQueries({ queryKey: ["teacher_subjects_all"] });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Matières de {teacher.full_name}</DialogTitle>
        </DialogHeader>
        <div className="space-y-2 max-h-96 overflow-auto">
          {subjects.length === 0 && (
            <p className="text-sm text-muted-foreground">Aucune matière disponible.</p>
          )}
          {subjects.map((s: any) => (
            <div key={s.id} className="flex items-center gap-2 py-1">
              <Checkbox
                id={`subj-${s.id}`}
                checked={assignedSet.has(s.id)}
                disabled={!canEdit}
                onCheckedChange={(v) => toggle(s.id, !!v)}
              />
              <Label htmlFor={`subj-${s.id}`} className="cursor-pointer">
                {s.name}
              </Label>
            </div>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
