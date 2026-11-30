import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader, FormDialog } from "@/components/FormDialog";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { Trash2 } from "lucide-react";
import { useConfirm } from "@/lib/confirm";

export const Route = createFileRoute("/_app/hr/calendar")({
  component: CalendarPage,
});

type Period = {
  id: string;
  start_date: string;
  end_date: string;
  type: string;
  label: string | null;
  year: string;
};

const TYPE_COLOR: Record<string, string> = {
  cours: "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300",
  vacances: "bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300",
  examen: "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300",
};

function CalendarPage() {
  const qc = useQueryClient();
  const confirm = useConfirm();
  const { data: periods = [] } = useQuery({
    queryKey: ["school-calendar"],
    queryFn: async () =>
      ((await supabase.from("school_calendar").select("*").order("start_date")).data ??
        []) as Period[],
  });

  const refresh = () => qc.invalidateQueries({ queryKey: ["school-calendar"] });

  return (
    <div>
      <PageHeader
        title="Calendrier scolaire"
        description="Périodes de cours, vacances et examens. Les vacances sont exclues du calcul de paie."
      />

      <div className="mb-4">
        <FormDialog<{
          label: string;
          type: string;
          start_date: string;
          end_date: string;
          year: string;
        }>
          title="Nouvelle période"
          fields={[
            { name: "label", label: "Libellé" },
            {
              name: "type",
              label: "Type",
              type: "select",
              required: true,
              options: [
                { label: "Cours", value: "cours" },
                { label: "Vacances", value: "vacances" },
                { label: "Examen", value: "examen" },
              ],
            },
            { name: "start_date", label: "Début", type: "date", required: true },
            { name: "end_date", label: "Fin", type: "date", required: true },
            { name: "year", label: "Année scolaire" },
          ]}
          initial={{ label: "", type: "cours", start_date: "", end_date: "", year: "2025-2026" }}
          onSubmit={async (v) => {
            if (v.end_date < v.start_date) return toast.error("Date de fin avant date de début");
            const { error } = await supabase.from("school_calendar").insert({
              label: v.label || null,
              type: v.type,
              start_date: v.start_date,
              end_date: v.end_date,
              year: v.year || "2025-2026",
            });
            if (error) toast.error(error.message);
            else {
              toast.success("Ajouté");
              refresh();
            }
          }}
        />
      </div>

      <div className="bg-card rounded-2xl border border-border overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-secondary/50">
            <tr>
              <th className="text-left p-3">Libellé</th>
              <th className="text-left p-3">Type</th>
              <th className="text-left p-3">Début</th>
              <th className="text-left p-3">Fin</th>
              <th className="text-left p-3">Année</th>
              <th className="p-3"></th>
            </tr>
          </thead>
          <tbody>
            {periods.map((p) => (
              <tr key={p.id} className="border-t border-border">
                <td className="p-3">{p.label || "—"}</td>
                <td className="p-3">
                  <span className={`px-2 py-0.5 rounded text-xs ${TYPE_COLOR[p.type]}`}>
                    {p.type}
                  </span>
                </td>
                <td className="p-3 font-mono text-xs">{p.start_date}</td>
                <td className="p-3 font-mono text-xs">{p.end_date}</td>
                <td className="p-3 text-xs">{p.year}</td>
                <td className="p-3 text-right">
                  <Button
                    size="icon"
                    variant="ghost"
                    onClick={async () => {
                      if (!(await confirm({ title: "Supprimer cette période ?" }))) return;
                      const { error } = await supabase
                        .from("school_calendar")
                        .delete()
                        .eq("id", p.id);
                      if (error) toast.error(error.message);
                      else refresh();
                    }}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </td>
              </tr>
            ))}
            {periods.length === 0 && (
              <tr>
                <td colSpan={6} className="p-6 text-center text-muted-foreground">
                  Aucune période.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
