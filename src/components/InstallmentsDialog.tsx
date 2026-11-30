import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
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
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { Trash2, Plus, Check, RotateCcw, CalendarClock, Wallet, Receipt } from "lucide-react";
import { formatMoney } from "@/lib/app-settings";
import { printBulletin } from "@/lib/print";
import { useConfirm } from "@/lib/confirm";

const escHtml = (v: unknown) =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!,
  );

type Props = {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  student: any;
  currencySymbol: string;
  canEdit: boolean;
};

export function InstallmentsDialog({
  open,
  onOpenChange,
  student,
  currencySymbol,
  canEdit,
}: Props) {
  const askConfirm = useConfirm();
  const qc = useQueryClient();
  const [genCount, setGenCount] = useState(12);
  const [payMethod, setPayMethod] = useState("cash");
  const [genStart, setGenStart] = useState(new Date().toISOString().slice(0, 10));
  const [newDate, setNewDate] = useState("");
  const [newAmount, setNewAmount] = useState(0);
  const [newLabel, setNewLabel] = useState("");
  const [confirmAction, setConfirmAction] = useState<null | "cashAll" | "uncashAll">(null);
  const [printPrompt, setPrintPrompt] = useState<any[] | null>(null);

  const { data: installments = [] } = useQuery({
    queryKey: ["installments", student?.id],
    enabled: !!student?.id && open,
    queryFn: async () =>
      (
        await supabase
          .from("payment_installments")
          .select("*")
          .eq("student_id", student.id)
          .order("due_date")
      ).data ?? [],
  });

  const refresh = () => qc.invalidateQueries({ queryKey: ["installments", student?.id] });

  const totalPlanned = installments.reduce((a: number, i: any) => a + Number(i.amount), 0);
  const totalPaid = installments
    .filter((i: any) => i.status === "paid")
    .reduce((a: number, i: any) => a + Number(i.amount), 0);

  const generate = async () => {
    if (genCount < 1) return toast.error("Nombre d'échéances invalide");
    const tuition = Number(student.tuition_fee || 0);
    if (tuition <= 0) return toast.error("Frais de scolarité non défini");
    const per = Math.round((tuition / genCount) * 100) / 100;
    const start = new Date(genStart);
    const rows = Array.from({ length: genCount }, (_, i) => {
      const d = new Date(start);
      d.setMonth(d.getMonth() + i);
      const amount =
        i === genCount - 1 ? Math.round((tuition - per * (genCount - 1)) * 100) / 100 : per;
      return {
        student_id: student.id,
        due_date: d.toISOString().slice(0, 10),
        amount,
        label: `Mensualité ${d.toLocaleDateString("fr-FR", { month: "long", year: "numeric" })}`,
        status: "pending",
      };
    });
    const { error } = await supabase.from("payment_installments").insert(rows);
    if (error) return toast.error(error.message);
    toast.success("Échéancier généré");
    refresh();
  };

  const addOne = async () => {
    if (!newDate || newAmount <= 0) return toast.error("Date et montant requis");
    const { error } = await supabase.from("payment_installments").insert({
      student_id: student.id,
      due_date: newDate,
      amount: newAmount,
      label: newLabel || null,
      status: "pending",
    });
    if (error) return toast.error(error.message);
    setNewDate("");
    setNewAmount(0);
    setNewLabel("");
    refresh();
  };

  const togglePaid = async (i: any) => {
    if (i.status === "paid") {
      // Unmark + delete linked payment if any
      if (i.paid_payment_id) {
        await supabase.from("student_payments").delete().eq("id", i.paid_payment_id);
      }
      const { error } = await supabase
        .from("payment_installments")
        .update({ status: "pending", paid_payment_id: null })
        .eq("id", i.id);
      if (error) return toast.error(error.message);
    } else {
      // Create a real payment and link it
      const { data: pay, error: pErr } = await supabase
        .from("student_payments")
        .insert({
          student_id: student.id,
          amount: i.amount,
          payment_date: new Date().toISOString().slice(0, 10),
          method: payMethod,
          notes: i.label || "Mensualité",
        })
        .select()
        .single();
      if (pErr) return toast.error(pErr.message);
      const { error } = await supabase
        .from("payment_installments")
        .update({ status: "paid", paid_payment_id: pay.id })
        .eq("id", i.id);
      if (error) return toast.error(error.message);
      toast.success("Mensualité encaissée");
      qc.invalidateQueries({ queryKey: ["payments"] });
    }
    refresh();
  };

  const remove = async (id: string) => {
    if (!(await askConfirm({ description: "Supprimer cette échéance ?" }))) return;
    const { error } = await supabase.from("payment_installments").delete().eq("id", id);
    if (error) return toast.error(error.message);
    refresh();
  };

  const allPaid = installments.length > 0 && installments.every((i: any) => i.status === "paid");

  const requestToggleAll = () => {
    if (installments.length === 0) return;
    setConfirmAction(allPaid ? "uncashAll" : "cashAll");
  };

  const executeToggleAll = async () => {
    if (allPaid) {
      const ids = installments.map((i: any) => i.paid_payment_id).filter(Boolean);
      if (ids.length) await supabase.from("student_payments").delete().in("id", ids);
      const { error } = await supabase
        .from("payment_installments")
        .update({ status: "pending", paid_payment_id: null })
        .eq("student_id", student.id);
      setConfirmAction(null);
      if (error) return toast.error(error.message);
      toast.success("Mensualités décochées");
    } else {
      const pending = installments.filter((i: any) => i.status !== "paid");
      const today = new Date().toISOString().slice(0, 10);
      const { data: pays, error: pErr } = await supabase
        .from("student_payments")
        .insert(
          pending.map((i: any) => ({
            student_id: student.id,
            amount: i.amount,
            payment_date: today,
            method: payMethod,
            notes: i.label || "Mensualité",
          })),
        )
        .select();
      if (pErr) {
        setConfirmAction(null);
        return toast.error(pErr.message);
      }
      await Promise.all(
        (pays || []).map((p: any, idx: number) =>
          supabase
            .from("payment_installments")
            .update({ status: "paid", paid_payment_id: p.id })
            .eq("id", pending[idx].id),
        ),
      );
      toast.success("Toutes les mensualités encaissées");
      setConfirmAction(null);
      setPrintPrompt(pending);
    }
    qc.invalidateQueries({ queryKey: ["payments"] });
    refresh();
  };

  const printAllReceipts = (items: any[]) => {
    if (!items.length) return;
    const w = window.open("", "_blank", "width=900,height=700");
    if (!w) return toast.error("Pop-up bloqué");
    const today = new Date().toLocaleDateString("fr-FR");
    const tuition = Number(student?.tuition_fee || 0);
    let cumulPaid = installments
      .filter((x: any) => x.status === "paid" && !items.find((it: any) => it.id === x.id))
      .reduce((a: number, x: any) => a + Number(x.amount), 0);
    const sections = items
      .map((i: any, k: number) => {
        cumulPaid += Number(i.amount);
        const remaining = Math.max(0, tuition - cumulPaid);
        const idx = installments.findIndex((x: any) => x.id === i.id);
        const num = `ECH-${(idx + 1).toString().padStart(3, "0")}-${i.id.slice(0, 6).toUpperCase()}`;
        return `<section style="page-break-after:${k < items.length - 1 ? "always" : "auto"};padding:20px;font-family:sans-serif">
        <h2 style="margin:0 0 8px">Reçu d'échéance N° ${num}</h2>
        <div>Date d'impression : ${today}</div>
        <div><b>Élève :</b> ${escHtml(student?.full_name)} ${student?.classes?.name ? `(${escHtml(student.classes.name)})` : ""}</div>
        <table style="width:100%;border-collapse:collapse;margin-top:16px;font-size:14px">
          <tr><td style="padding:6px;border:1px solid #ccc"><b>Numéro</b></td><td style="padding:6px;border:1px solid #ccc">${num}</td></tr>
          <tr><td style="padding:6px;border:1px solid #ccc"><b>Date d'échéance</b></td><td style="padding:6px;border:1px solid #ccc">${escHtml(i.due_date)}</td></tr>
          <tr><td style="padding:6px;border:1px solid #ccc"><b>Libellé</b></td><td style="padding:6px;border:1px solid #ccc">${escHtml(i.label || "Mensualité")}</td></tr>
          <tr><td style="padding:6px;border:1px solid #ccc"><b>Montant</b></td><td style="padding:6px;border:1px solid #ccc">${formatMoney(i.amount, currencySymbol)}</td></tr>
          <tr><td style="padding:6px;border:1px solid #ccc"><b>Statut</b></td><td style="padding:6px;border:1px solid #ccc;color:#0a8a0a"><b>Payée</b></td></tr>
          <tr><td style="padding:6px;border:1px solid #ccc"><b>Solde restant</b></td><td style="padding:6px;border:1px solid #ccc">${formatMoney(remaining, currencySymbol)}</td></tr>
        </table>
        <div style="margin-top:40px;display:flex;justify-content:space-between;font-size:12px;color:#666">
          <div style="border-top:1px solid #ccc;padding-top:6px;width:200px;text-align:center">Signature</div>
          <div style="border-top:1px solid #ccc;padding-top:6px;width:200px;text-align:center">Cachet</div>
        </div>
      </section>`;
      })
      .join("");
    w.document
      .write(`<!doctype html><html><head><meta charset="utf-8"/><title>Reçus mensualités</title>
      <style>@page{size:A4;margin:12mm}body{margin:0}.btn{position:fixed;top:10px;right:10px;padding:10px 16px;background:#3b5bdb;color:#fff;border:0;border-radius:6px;cursor:pointer}@media print{.btn{display:none}}</style>
      </head><body><button class="btn" onclick="window.print()">Imprimer / PDF</button>${sections}</body></html>`);
    w.document.close();
  };

  const today = new Date().toISOString().slice(0, 10);

  const printReceipt = (i: any) => {
    const idx = installments.findIndex((x: any) => x.id === i.id);
    const num = `ECH-${(idx + 1).toString().padStart(3, "0")}-${i.id.slice(0, 6).toUpperCase()}`;
    const isPaid = i.status === "paid";
    const isOverdue = !isPaid && i.due_date < today;
    const statusLabel = isPaid ? "Payée" : isOverdue ? "En retard" : "À venir";
    const remaining = installments
      .filter((x: any) => x.status !== "paid" && (isPaid ? true : x.id !== i.id))
      .reduce((a: number, x: any) => a + Number(x.amount), 0);
    printBulletin({
      title: `Reçu d'échéance N° ${num}`,
      student: student?.full_name,
      classe: student?.classes?.name,
      headerRight: `Statut : ${statusLabel}`,
      meta: {
        "Numéro :": num,
        "Date d'échéance :": i.due_date,
        "Libellé :": i.label || "Mensualité",
        "Montant :": formatMoney(i.amount, currencySymbol),
        "Statut :": statusLabel,
        "Solde restant :": formatMoney(remaining, currencySymbol),
      },
      columns: ["Numéro", "Date", "Libellé", "Statut", "Montant"],
      rows: [
        [
          num,
          i.due_date,
          i.label || "Mensualité",
          statusLabel,
          formatMoney(i.amount, currencySymbol),
        ],
      ],
      footer: `Solde restant après cette échéance : ${formatMoney(remaining, currencySymbol)}`,
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <CalendarClock className="size-5" />
            Échéancier — {student?.full_name}
            {` (#${
              student?.matricule ||
              String(student?.id || "")
                .slice(0, 8)
                .toUpperCase()
            })`}
          </DialogTitle>
        </DialogHeader>

        <div className="grid grid-cols-3 gap-2 text-sm">
          <div className="rounded-lg border p-3">
            <div className="text-muted-foreground text-xs">Frais</div>
            <div className="font-semibold">{formatMoney(student?.tuition_fee, currencySymbol)}</div>
          </div>
          <div className="rounded-lg border p-3">
            <div className="text-muted-foreground text-xs">Planifié</div>
            <div className="font-semibold">{formatMoney(totalPlanned, currencySymbol)}</div>
          </div>
          <div className="rounded-lg border p-3">
            <div className="text-muted-foreground text-xs">Payé</div>
            <div className="font-semibold text-emerald-600">
              {formatMoney(totalPaid, currencySymbol)}
            </div>
          </div>
        </div>

        {canEdit && installments.length === 0 && (
          <div className="rounded-lg border border-dashed p-3 space-y-2">
            <p className="text-sm font-medium">Générer un paiement mensualisé</p>
            <div className="flex flex-wrap gap-2 items-end">
              <div>
                <Label className="text-xs">Nombre de mois</Label>
                <Input
                  type="number"
                  min={1}
                  max={24}
                  value={genCount}
                  onChange={(e) => setGenCount(Number(e.target.value))}
                  className="w-24"
                />
              </div>
              <div>
                <Label className="text-xs">Premier mois</Label>
                <Input type="date" value={genStart} onChange={(e) => setGenStart(e.target.value)} />
              </div>
              <Button onClick={generate}>Générer</Button>
            </div>
            <p className="text-xs text-muted-foreground">
              Répartit les frais de scolarité en mensualités égales.
            </p>
          </div>
        )}

        {canEdit && installments.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <Wallet className="size-4 text-muted-foreground" />
            <Label className="text-xs">Méthode d'encaissement :</Label>
            <Select value={payMethod} onValueChange={setPayMethod}>
              <SelectTrigger className="h-8 w-36">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="cash">Espèces</SelectItem>
                <SelectItem value="card">Carte</SelectItem>
                <SelectItem value="transfer">Virement</SelectItem>
                <SelectItem value="check">Chèque</SelectItem>
              </SelectContent>
            </Select>
            <Button
              size="sm"
              variant={allPaid ? "outline" : "default"}
              className="ml-auto h-8 gap-1.5"
              onClick={requestToggleAll}
            >
              {allPaid ? (
                <>
                  <RotateCcw className="size-4" /> Tout décocher
                </>
              ) : (
                <>
                  <Check className="size-4" /> Tout encaisser
                </>
              )}
            </Button>
          </div>
        )}

        <div className="space-y-1">
          {installments.map((i: any) => {
            const isPaid = i.status === "paid";
            const isOverdue = !isPaid && i.due_date < today;
            return (
              <div
                key={i.id}
                className="flex items-center justify-between gap-2 rounded-lg border p-2 text-sm"
              >
                <div className="flex-1 min-w-0">
                  <div className="font-medium truncate">{i.label || "Échéance"}</div>
                  <div className="text-xs text-muted-foreground">Échéance : {i.due_date}</div>
                </div>
                <div className="font-semibold">{formatMoney(i.amount, currencySymbol)}</div>
                {isPaid ? (
                  <Badge className="bg-emerald-600">Payée</Badge>
                ) : isOverdue ? (
                  <Badge variant="destructive">En retard</Badge>
                ) : (
                  <Badge variant="secondary">À venir</Badge>
                )}
                <Button
                  size="icon"
                  variant="ghost"
                  title="Imprimer le reçu"
                  onClick={() => printReceipt(i)}
                >
                  <Receipt className="size-4" />
                </Button>
                {canEdit && (
                  <>
                    <Button
                      size="icon"
                      variant="ghost"
                      title={isPaid ? "Marquer non payée" : "Marquer payée"}
                      onClick={() => togglePaid(i)}
                    >
                      {isPaid ? <RotateCcw className="size-4" /> : <Check className="size-4" />}
                    </Button>
                    <Button size="icon" variant="ghost" onClick={() => remove(i.id)}>
                      <Trash2 className="size-4 text-destructive" />
                    </Button>
                  </>
                )}
              </div>
            );
          })}
          {installments.length === 0 && (
            <p className="text-sm text-muted-foreground text-center py-4">Aucune échéance.</p>
          )}
        </div>

        {canEdit && (
          <div className="rounded-lg border p-3 space-y-2">
            <p className="text-sm font-medium">Ajouter une échéance</p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <div>
                <Label className="text-xs">Date</Label>
                <Input type="date" value={newDate} onChange={(e) => setNewDate(e.target.value)} />
              </div>
              <div>
                <Label className="text-xs">Montant</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={newAmount}
                  onChange={(e) => setNewAmount(Number(e.target.value))}
                />
              </div>
              <div className="col-span-2">
                <Label className="text-xs">Libellé</Label>
                <Input
                  value={newLabel}
                  onChange={(e) => setNewLabel(e.target.value)}
                  placeholder="Ex. Tranche 1"
                />
              </div>
            </div>
            <Button size="sm" onClick={addOne}>
              <Plus className="size-4" /> Ajouter
            </Button>
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Fermer
          </Button>
        </DialogFooter>
      </DialogContent>

      <AlertDialog open={confirmAction !== null} onOpenChange={(o) => !o && setConfirmAction(null)}>
        <AlertDialogContent className="max-w-md">
          <AlertDialogHeader>
            <div
              className={`mx-auto flex size-14 items-center justify-center rounded-full ${confirmAction === "cashAll" ? "bg-emerald-100 text-emerald-600 dark:bg-emerald-950 dark:text-emerald-400" : "bg-amber-100 text-amber-600 dark:bg-amber-950 dark:text-amber-400"}`}
            >
              {confirmAction === "cashAll" ? (
                <Wallet className="size-7" />
              ) : (
                <RotateCcw className="size-7" />
              )}
            </div>
            <AlertDialogTitle className="text-center text-xl">
              {confirmAction === "cashAll"
                ? "Encaisser toutes les mensualités ?"
                : "Annuler tous les encaissements ?"}
            </AlertDialogTitle>
            <AlertDialogDescription className="text-center">
              {confirmAction === "cashAll" ? (
                <>
                  Vous êtes sur le point d'encaisser{" "}
                  <span className="font-semibold text-foreground">
                    {installments.filter((i: any) => i.status !== "paid").length} mensualité(s)
                  </span>{" "}
                  pour un total de{" "}
                  <span className="font-semibold text-emerald-600">
                    {formatMoney(
                      installments
                        .filter((i: any) => i.status !== "paid")
                        .reduce((a: number, i: any) => a + Number(i.amount), 0),
                      currencySymbol,
                    )}
                  </span>
                  . Les paiements correspondants seront créés avec la méthode «&nbsp;{payMethod}
                  &nbsp;».
                </>
              ) : (
                <>
                  Toutes les mensualités seront marquées comme non payées et les paiements
                  correspondants seront{" "}
                  <span className="font-semibold text-destructive">supprimés définitivement</span>.
                </>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Annuler</AlertDialogCancel>
            <AlertDialogAction
              onClick={executeToggleAll}
              className={
                confirmAction === "cashAll"
                  ? "bg-emerald-600 hover:bg-emerald-700"
                  : "bg-destructive hover:bg-destructive/90"
              }
            >
              {confirmAction === "cashAll" ? "Confirmer l'encaissement" : "Oui, tout décocher"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={printPrompt !== null} onOpenChange={(o) => !o && setPrintPrompt(null)}>
        <AlertDialogContent className="max-w-md">
          <AlertDialogHeader>
            <div className="mx-auto flex size-14 items-center justify-center rounded-full bg-primary/10 text-primary">
              <Receipt className="size-7" />
            </div>
            <AlertDialogTitle className="text-center text-xl">
              Imprimer les reçus ?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-center">
              Souhaitez-vous imprimer un reçu pour chacune des{" "}
              <span className="font-semibold text-foreground">
                {printPrompt?.length ?? 0} mensualité(s)
              </span>{" "}
              encaissée(s) ?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setPrintPrompt(null)}>Plus tard</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (printPrompt) printAllReceipts(printPrompt);
                setPrintPrompt(null);
              }}
            >
              Imprimer maintenant
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Dialog>
  );
}
