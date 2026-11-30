import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { History, Printer } from "lucide-react";
import { formatMoney } from "@/lib/app-settings";
import { printBulletin } from "@/lib/print";

const MONTHS = [
  "Janvier",
  "Février",
  "Mars",
  "Avril",
  "Mai",
  "Juin",
  "Juillet",
  "Août",
  "Septembre",
  "Octobre",
  "Novembre",
  "Décembre",
];

type Props = {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  student: any;
  currencySymbol: string;
};

export function MealHistoryDialog({ open, onOpenChange, student, currencySymbol }: Props) {
  const [year, setYear] = useState<number | "all">(new Date().getFullYear());

  const { data: rows = [] } = useQuery({
    queryKey: ["meal_history", student?.id, year],
    enabled: !!student?.id && open,
    queryFn: async () => {
      let q = supabase
        .from("meal_payments")
        .select("*")
        .eq("student_id", student.id)
        .order("period_year", { ascending: false })
        .order("period_month", { ascending: false });
      if (year !== "all") q = q.eq("period_year", year);
      return (await q).data ?? [];
    },
  });

  const totalPaid = rows
    .filter((r: any) => r.status === "paid")
    .reduce((a: number, r: any) => a + Number(r.amount), 0);
  const countPaid = rows.filter((r: any) => r.status === "paid").length;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <History className="size-5" />
            Historique restauration — {student?.full_name}
            {` (#${
              student?.matricule ||
              String(student?.id || "")
                .slice(0, 8)
                .toUpperCase()
            })`}
          </DialogTitle>
        </DialogHeader>

        <div className="flex items-end gap-3">
          <div>
            <Label className="text-xs">Année</Label>
            <div className="flex gap-2">
              <Input
                type="number"
                className="w-28"
                value={year === "all" ? "" : year}
                onChange={(e) => setYear(e.target.value ? Number(e.target.value) : "all")}
                placeholder="Toutes"
              />
              <Button variant="outline" size="sm" onClick={() => setYear("all")}>
                Toutes
              </Button>
            </div>
          </div>
          <div className="ml-auto grid grid-cols-2 gap-2 text-sm">
            <div className="rounded-lg border p-2 text-center">
              <div className="text-xs text-muted-foreground">Mois payés</div>
              <div className="font-semibold">{countPaid}</div>
            </div>
            <div className="rounded-lg border p-2 text-center">
              <div className="text-xs text-muted-foreground">Total payé</div>
              <div className="font-semibold text-emerald-600">
                {formatMoney(totalPaid, currencySymbol)}
              </div>
            </div>
          </div>
        </div>

        <div className="space-y-1">
          {rows.length === 0 && (
            <p className="text-sm text-muted-foreground text-center py-6">
              Aucun paiement enregistré.
            </p>
          )}
          {rows.map((r: any) => {
            const isPaid = r.status === "paid";
            return (
              <div key={r.id} className="flex items-center gap-3 rounded-lg border p-2 text-sm">
                <div className="flex-1 min-w-0">
                  <div className="font-medium">
                    {MONTHS[r.period_month - 1]} {r.period_year}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {isPaid && r.payment_date
                      ? `Payé le ${r.payment_date} · ${r.method}`
                      : "Non payé"}
                  </div>
                </div>
                <div className="font-semibold">{formatMoney(r.amount, currencySymbol)}</div>
                {isPaid ? (
                  <Badge className="bg-emerald-600">Payé</Badge>
                ) : (
                  <Badge variant="secondary">À payer</Badge>
                )}
                {isPaid && (
                  <Button
                    size="icon"
                    variant="ghost"
                    title="Reçu PDF"
                    onClick={() => {
                      const label = `${MONTHS[r.period_month - 1]} ${r.period_year}`;
                      const methodLabel =
                        (
                          {
                            cash: "Espèces",
                            card: "Carte",
                            transfer: "Virement",
                            check: "Chèque",
                          } as Record<string, string>
                        )[r.method] || r.method;
                      printBulletin({
                        title: `Reçu de cantine — ${label}`,
                        student: student?.full_name,
                        classe: student?.classes?.name ?? "",
                        format: "A5",
                        meta: {
                          "Période :": label,
                          "Date de paiement :": r.payment_date ?? "—",
                          "Méthode :": methodLabel,
                          "Référence :": r.id?.slice(0, 8).toUpperCase(),
                        },
                        columns: ["Désignation", "Montant"],
                        rows: [
                          [
                            `Restauration scolaire — ${MONTHS[r.period_month - 1]}`,
                            formatMoney(r.amount, currencySymbol),
                          ],
                        ],
                        footer: `Total payé : ${formatMoney(r.amount, currencySymbol)}`,
                      });
                    }}
                  >
                    <Printer className="size-4" />
                  </Button>
                )}
              </div>
            );
          })}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Fermer
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
