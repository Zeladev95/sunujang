import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader, FormDialog } from "@/components/FormDialog";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { Trash2, Sparkles } from "lucide-react";
import { useConfirm } from "@/lib/confirm";

export const Route = createFileRoute("/_app/hr/holidays")({
  component: HolidaysPage,
});

type Holiday = {
  id: string;
  name: string;
  date: string;
  is_paid: boolean;
  is_recurring: boolean;
};

const SN_DEFAULTS = [
  { name: "Jour de l'an", date: "01-01" },
  { name: "Fête de l'Indépendance", date: "04-04" },
  { name: "Fête du travail", date: "05-01" },
  { name: "Assomption", date: "08-15" },
  { name: "Toussaint", date: "11-01" },
  { name: "Noël", date: "12-25" },
];

function HolidaysPage() {
  const qc = useQueryClient();
  const confirm = useConfirm();
  const { data: holidays = [] } = useQuery({
    queryKey: ["holidays"],
    queryFn: async () =>
      ((await supabase.from("holidays").select("*").order("date")).data ?? []) as Holiday[],
  });

  const refresh = () => qc.invalidateQueries({ queryKey: ["holidays"] });

  const initDefaults = async () => {
    const year = new Date().getFullYear();
    const rows = SN_DEFAULTS.map((d) => ({
      name: d.name,
      date: `${year}-${d.date}`,
      is_paid: true,
      is_recurring: true,
    }));
    const { error } = await supabase.from("holidays").insert(rows);
    if (error) toast.error(error.message);
    else {
      toast.success("Jours fériés sénégalais initialisés");
      refresh();
    }
  };

  return (
    <div>
      <PageHeader title="Jours fériés" description="Liste des fériés (récurrents ou ponctuels)." />

      <div className="flex gap-2 mb-4 flex-wrap">
        <FormDialog<{ name: string; date: string; is_paid: string; is_recurring: string }>
          title="Nouveau jour férié"
          fields={[
            { name: "name", label: "Nom", required: true },
            { name: "date", label: "Date", type: "date", required: true },
            {
              name: "is_paid",
              label: "Payé ?",
              type: "select",
              options: [
                { label: "Oui", value: "true" },
                { label: "Non", value: "false" },
              ],
            },
            {
              name: "is_recurring",
              label: "Récurrent (chaque année) ?",
              type: "select",
              options: [
                { label: "Oui", value: "true" },
                { label: "Non", value: "false" },
              ],
            },
          ]}
          initial={{ name: "", date: "", is_paid: "true", is_recurring: "false" }}
          onSubmit={async (v) => {
            const { error } = await supabase.from("holidays").insert({
              name: v.name,
              date: v.date,
              is_paid: v.is_paid === "true",
              is_recurring: v.is_recurring === "true",
            });
            if (error) toast.error(error.message);
            else {
              toast.success("Ajouté");
              refresh();
            }
          }}
        />
        <Button variant="outline" onClick={initDefaults}>
          <Sparkles className="size-4 mr-1" /> Initialiser fériés Sénégal
        </Button>
      </div>

      <div className="bg-card rounded-2xl border border-border overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-secondary/50">
            <tr>
              <th className="text-left p-3">Date</th>
              <th className="text-left p-3">Nom</th>
              <th className="p-3">Payé</th>
              <th className="p-3">Récurrent</th>
              <th className="p-3"></th>
            </tr>
          </thead>
          <tbody>
            {holidays.map((h) => (
              <tr key={h.id} className="border-t border-border">
                <td className="p-3 font-mono text-xs">{h.date}</td>
                <td className="p-3">{h.name}</td>
                <td className="p-3 text-center">{h.is_paid ? "✓" : "—"}</td>
                <td className="p-3 text-center">{h.is_recurring ? "✓" : "—"}</td>
                <td className="p-3 text-right">
                  <Button
                    size="icon"
                    variant="ghost"
                    onClick={async () => {
                      if (!(await confirm({ title: "Supprimer ce jour férié ?" }))) return;
                      const { error } = await supabase.from("holidays").delete().eq("id", h.id);
                      if (error) toast.error(error.message);
                      else refresh();
                    }}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </td>
              </tr>
            ))}
            {holidays.length === 0 && (
              <tr>
                <td colSpan={5} className="p-6 text-center text-muted-foreground">
                  Aucun jour férié.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
