import { useState, useMemo } from "react";
import { useServerFn } from "@tanstack/react-start";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Bell, Send, Mail, AlertCircle } from "lucide-react";
import { toast } from "sonner";
import { sendParentNotifications } from "@/lib/notifications.functions";
import { notificationFeedback } from "@/lib/notification-outcome";
import { formatMoney, useAppSettings } from "@/lib/app-settings";

type Row = {
  id: string;
  full_name: string;
  parent_email?: string | null;
  classes?: { name?: string } | null;
  paid: number;
  balance: number;
  tuition_fee: number;
};

export function PaymentRemindersDialog({ studentSummary }: { studentSummary: any[] }) {
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [subject, setSubject] = useState("Rappel : solde de scolarité");
  const [intro, setIntro] = useState(
    "Cher parent, nous vous rappelons qu'un solde de scolarité reste à régler pour votre enfant. Merci de bien vouloir procéder au règlement dans les meilleurs délais.",
  );
  const [sending, setSending] = useState(false);
  const settings = useAppSettings();
  const sym = settings.currency_symbol;
  const send = useServerFn(sendParentNotifications);

  const eligible: Row[] = useMemo(
    () =>
      (studentSummary ?? [])
        .filter((s) => s.balance > 0 && s.parent_email)
        .map((s) => ({
          id: s.id,
          full_name: s.full_name,
          parent_email: s.parent_email,
          classes: s.classes,
          paid: s.paid,
          balance: s.balance,
          tuition_fee: s.tuition_fee,
        })),
    [studentSummary],
  );

  const noEmailCount = (studentSummary ?? []).filter(
    (s) => s.balance > 0 && !s.parent_email,
  ).length;

  const toggle = (id: string) => {
    setSelected((prev) => {
      const n = new Set(prev);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  };
  const allSelected = selected.size > 0 && selected.size === eligible.length;
  const toggleAll = () => {
    if (allSelected) setSelected(new Set());
    else setSelected(new Set(eligible.map((s) => s.id)));
  };

  const handleSend = async () => {
    if (selected.size === 0) return toast.error("Sélectionnez au moins un destinataire.");
    setSending(true);
    try {
      // Group by email in case multiple students share a parent_email
      const byEmail = new Map<string, Row[]>();
      for (const s of eligible) {
        if (!selected.has(s.id) || !s.parent_email) continue;
        const arr = byEmail.get(s.parent_email) ?? [];
        arr.push(s);
        byEmail.set(s.parent_email, arr);
      }

      let totalQueued = 0;
      let whatsappSent = 0;
      let errorMessage: string | undefined;
      for (const [email, rows] of byEmail.entries()) {
        const rowsHtml = rows
          .map(
            (s) =>
              `<li><strong>${escapeHtml(s.full_name)}</strong>${
                s.classes?.name ? ` (${escapeHtml(s.classes.name)})` : ""
              } — Solde dû : <strong>${escapeHtml(formatMoney(s.balance, sym))}</strong></li>`,
          )
          .join("");
        const html = `
          <h2>Rappel de scolarité</h2>
          <p>${escapeHtml(intro)}</p>
          <ul>${rowsHtml}</ul>
          <p>Pour toute question, n'hésitez pas à contacter le secrétariat.</p>
        `;
        const res = await send({
          data: {
            recipients: [email],
            subject,
            html,
            label: "payment-reminder",
          },
        });
        totalQueued += res.queued;
        whatsappSent += res.whatsappSent;
        errorMessage ??= res.errorMessage;
      }
      const feedback = notificationFeedback({
        queued: totalQueued,
        total: byEmail.size,
        whatsappSent,
        errorMessage,
      });
      toast[feedback.level](feedback.message);
      if (feedback.level === "success") {
        setOpen(false);
        setSelected(new Set());
      }
    } catch (e: any) {
      toast.error(e?.message ?? "Erreur lors de l'envoi.");
    } finally {
      setSending(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline">
          <Bell className="size-3" /> Relances
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-3xl max-h-[85vh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Mail className="size-5" /> Relances de paiement aux parents
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-3 overflow-y-auto pr-1">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <Label className="text-xs">Sujet</Label>
              <Input value={subject} onChange={(e) => setSubject(e.target.value)} />
            </div>
            <div className="flex items-end gap-2 text-sm text-muted-foreground">
              <span>
                <strong className="text-foreground">{eligible.length}</strong> élève(s) éligible(s)
              </span>
              {noEmailCount > 0 && (
                <span className="flex items-center gap-1 text-amber-600">
                  <AlertCircle className="size-3" /> {noEmailCount} sans email parent
                </span>
              )}
            </div>
          </div>
          <div>
            <Label className="text-xs">Message d'introduction</Label>
            <Textarea
              value={intro}
              onChange={(e) => setIntro(e.target.value)}
              rows={3}
              className="resize-none"
            />
          </div>

          <div className="border rounded-lg overflow-hidden">
            <div className="flex items-center gap-2 px-3 py-2 border-b bg-muted/40 text-xs font-medium">
              <Checkbox
                checked={allSelected}
                onCheckedChange={toggleAll}
                aria-label="Tout sélectionner"
              />
              <span className="flex-1">Élève</span>
              <span className="hidden sm:inline w-32 truncate">Email parent</span>
              <span className="w-24 text-right">Solde dû</span>
            </div>
            <div className="max-h-[40vh] overflow-y-auto">
              {eligible.length === 0 ? (
                <p className="p-6 text-center text-sm text-muted-foreground">
                  Aucun élève avec solde dû et email parent renseigné.
                </p>
              ) : (
                eligible.map((s) => (
                  <label
                    key={s.id}
                    className="flex items-center gap-2 px-3 py-2 border-b last:border-0 text-sm hover:bg-muted/30 cursor-pointer"
                  >
                    <Checkbox checked={selected.has(s.id)} onCheckedChange={() => toggle(s.id)} />
                    <div className="flex-1 min-w-0">
                      <p className="font-medium truncate">{s.full_name}</p>
                      <p className="text-xs text-muted-foreground truncate">
                        {s.classes?.name ?? "—"}
                      </p>
                    </div>
                    <span className="hidden sm:inline w-32 text-xs text-muted-foreground truncate">
                      {s.parent_email}
                    </span>
                    <span className="w-24 text-right font-semibold text-destructive">
                      {formatMoney(s.balance, sym)}
                    </span>
                  </label>
                ))
              )}
            </div>
          </div>
        </div>

        <DialogFooter className="gap-2">
          <span className="text-xs text-muted-foreground mr-auto self-center">
            {selected.size} destinataire(s) sélectionné(s)
          </span>
          <Button variant="ghost" onClick={() => setOpen(false)} disabled={sending}>
            Annuler
          </Button>
          <Button onClick={handleSend} disabled={sending || selected.size === 0}>
            <Send className="size-3" /> {sending ? "Envoi…" : "Envoyer les relances"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function escapeHtml(s: string): string {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}
