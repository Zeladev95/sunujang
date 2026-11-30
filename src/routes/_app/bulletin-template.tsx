import { createFileRoute } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { useSchoolId } from "@/lib/school";
import { useAppSettings } from "@/lib/app-settings";
import { PageHeader } from "@/components/FormDialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import { Plus, Trash2, Save, Eye, RotateCcw } from "lucide-react";
import { printBulletin } from "@/lib/print";
import {
  DEFAULT_BULLETIN_TEMPLATE,
  appreciationFor,
  mentionFor,
  normalizeTemplate,
  useBulletinTemplate,
  type BulletinTemplate,
} from "@/lib/bulletin-template";

export const Route = createFileRoute("/_app/bulletin-template")({
  component: BulletinTemplatePage,
});

const TOGGLES: { key: keyof BulletinTemplate; label: string; hint: string }[] = [
  { key: "show_dev_compo", label: "Colonnes Devoir / Composition", hint: "Détail des évaluations" },
  { key: "show_mention", label: "Colonne Mention", hint: "Mention par matière" },
  {
    key: "show_teacher_comments",
    label: "Appréciations des enseignants",
    hint: "Commentaires par matière",
  },
  { key: "show_rank", label: "Rang de l'élève", hint: "Classement dans la classe" },
  {
    key: "show_class_stats",
    label: "Statistiques de la classe",
    hint: "Moyenne, plus forte et plus faible",
  },
  {
    key: "show_general_appreciation",
    label: "Appréciation générale",
    hint: "Texte automatique du conseil",
  },
  { key: "show_signatures", label: "Zones de signature", hint: "Signature et cachet en bas" },
];

function BulletinTemplatePage() {
  const { hasRole } = useAuth();
  const isAdmin = hasRole("admin");
  const schoolId = useSchoolId();
  const qc = useQueryClient();
  const settings = useAppSettings();
  const { template, loading } = useBulletinTemplate();
  const [form, setForm] = useState<BulletinTemplate>(DEFAULT_BULLETIN_TEMPLATE);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!loading) setForm(template);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, JSON.stringify(template)]);

  const set = <K extends keyof BulletinTemplate>(k: K, v: BulletinTemplate[K]) =>
    setForm((f) => ({ ...f, [k]: v }));

  const save = async () => {
    if (!schoolId) return toast.error("Établissement introuvable");
    setSaving(true);
    const payload = {
      school_id: schoolId,
      title: form.title || "Bulletin de notes",
      paper_format: form.paper_format,
      orientation: form.orientation,
      header_note: form.header_note || null,
      footer_note: form.footer_note || null,
      signature_left_label: form.signature_left_label || "Signature",
      signature_right_label: form.signature_right_label || "Cachet",
      show_signatures: form.show_signatures,
      show_rank: form.show_rank,
      show_class_stats: form.show_class_stats,
      show_general_appreciation: form.show_general_appreciation,
      show_dev_compo: form.show_dev_compo,
      show_mention: form.show_mention,
      show_teacher_comments: form.show_teacher_comments,
      mentions: form.mentions.map((m) => ({ min: Number(m.min), label: m.label })),
      appreciations: form.appreciations.map((a) => ({ min: Number(a.min), text: a.text })),
    };
    const { error } = await supabase
      .from("bulletin_templates")
      .upsert(payload, { onConflict: "school_id" });
    setSaving(false);
    if (error) return toast.error(error.message);
    toast.success("Modèle de bulletin enregistré");
    qc.invalidateQueries({ queryKey: ["bulletin_template"] });
  };

  const preview = () => {
    const tpl = normalizeTemplate(form);
    const columns = [
      "Matière",
      "Coef.",
      ...(tpl.show_dev_compo ? ["Devoir", "Compo"] : []),
      "Moyenne",
      ...(tpl.show_mention ? ["Mention"] : []),
      ...(tpl.show_teacher_comments ? ["Appréciation"] : []),
    ];
    const demo = [
      { name: "Mathématiques", coef: 4, dev: 13.5, compo: 15, moy: 14.5, c: "Bon travail" },
      { name: "Français", coef: 3, dev: 11, compo: 12, moy: 11.6, c: "Peut mieux faire" },
      { name: "Anglais", coef: 2, dev: 16, compo: 17, moy: 16.6, c: "Excellent" },
    ];
    printBulletin({
      title: `${tpl.title} — T1`,
      student: "AISSATOU DIALLO (exemple)",
      classe: "6ème A",
      headerRight: `Moyenne : 14,20/20${tpl.show_rank ? " — Rang : 3ᵉ / 42" : ""}`,
      headerNote: tpl.header_note,
      meta: {
        "Matricule :": "DEMO-001",
        "Année scolaire :": settings.academic_year,
        "Trimestre :": "T1",
      },
      columns,
      rows: demo.map((d) => [
        d.name,
        d.coef,
        ...(tpl.show_dev_compo ? [d.dev.toFixed(2), d.compo.toFixed(2)] : []),
        d.moy.toFixed(2),
        ...(tpl.show_mention ? [mentionFor(tpl, d.moy)] : []),
        ...(tpl.show_teacher_comments ? [d.c] : []),
      ]),
      footer: `
        <div style="display:grid;grid-template-columns:repeat(${tpl.show_rank ? 4 : 3},1fr);gap:8px;margin-bottom:10px;font-weight:400">
          <div><div style="font-size:11px;opacity:.75">Total points</div><div style="font-size:14px;font-weight:700">127.80</div></div>
          <div><div style="font-size:11px;opacity:.75">Total coefs</div><div style="font-size:14px;font-weight:700">9</div></div>
          <div><div style="font-size:11px;opacity:.75">Moyenne générale</div><div style="font-size:14px;font-weight:700">14.20/20</div></div>
          ${tpl.show_rank ? `<div><div style="font-size:11px;opacity:.75">Rang</div><div style="font-size:14px;font-weight:700">3ᵉ / 42</div></div>` : ""}
        </div>
        ${
          tpl.show_class_stats
            ? `<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:10px;font-weight:400">
          <div><div style="font-size:11px;opacity:.75">Moyenne de la classe</div><div style="font-size:13px;font-weight:600">12.40/20</div></div>
          <div><div style="font-size:11px;opacity:.75">Plus forte moyenne</div><div style="font-size:13px;font-weight:600">17.10/20</div></div>
          <div><div style="font-size:11px;opacity:.75">Plus faible moyenne</div><div style="font-size:13px;font-weight:600">6.80/20</div></div>
        </div>`
            : ""
        }
        ${
          tpl.show_general_appreciation
            ? `<div style="border-top:1px solid rgba(0,0,0,.1);padding-top:8px;font-weight:400;text-align:left">
          <div style="font-size:11px;opacity:.75;margin-bottom:2px">Appréciation générale du conseil</div>
          <div style="font-size:13px;font-style:italic">${appreciationFor(tpl, 14.2, "F")}</div>
        </div>`
            : ""
        }
        ${tpl.footer_note ? `<div style="margin-top:8px;font-size:11px;font-weight:400;text-align:left;opacity:.8">${tpl.footer_note}</div>` : ""}
      `,
      format: tpl.paper_format,
      orientation: tpl.orientation,
      showSignatures: tpl.show_signatures,
      signatureLeftLabel: tpl.signature_left_label,
      signatureRightLabel: tpl.signature_right_label,
    });
  };

  return (
    <div>
      <PageHeader
        title="Modèle de bulletin"
        description="Composez le bulletin de notes propre à votre établissement."
        action={
          <div className="flex gap-2">
            <Button variant="outline" onClick={preview}>
              <Eye className="size-4" /> Aperçu
            </Button>
            {isAdmin && (
              <Button onClick={save} disabled={saving}>
                <Save className="size-4" /> Enregistrer
              </Button>
            )}
          </div>
        }
      />

      {!isAdmin && (
        <div className="mb-4 rounded-xl border border-border bg-secondary/40 p-3 text-sm text-muted-foreground">
          Consultation seule — seul un administrateur de l'établissement peut modifier le modèle.
        </div>
      )}

      <fieldset disabled={!isAdmin} className="space-y-6">
        <section className="bg-card rounded-2xl border border-border p-4 space-y-4">
          <h2 className="font-semibold">Présentation</h2>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="sm:col-span-3">
              <Label>Titre du bulletin</Label>
              <Input value={form.title} onChange={(e) => set("title", e.target.value)} />
            </div>
            <div>
              <Label>Format papier</Label>
              <Select
                value={form.paper_format}
                onValueChange={(v) => set("paper_format", v as BulletinTemplate["paper_format"])}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="A4">A4</SelectItem>
                  <SelectItem value="A5">A5</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Orientation</Label>
              <Select
                value={form.orientation}
                onValueChange={(v) => set("orientation", v as BulletinTemplate["orientation"])}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="portrait">Portrait</SelectItem>
                  <SelectItem value="landscape">Paysage</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label>Note d'en-tête (avant le tableau)</Label>
              <Textarea
                rows={2}
                value={form.header_note ?? ""}
                onChange={(e) => set("header_note", e.target.value)}
                placeholder="Ex. République du Sénégal — Inspection d'Académie de Dakar"
              />
            </div>
            <div>
              <Label>Mention de bas de bulletin</Label>
              <Textarea
                rows={2}
                value={form.footer_note ?? ""}
                onChange={(e) => set("footer_note", e.target.value)}
                placeholder="Ex. Bulletin à conserver — toute rature l'annule."
              />
            </div>
            <div>
              <Label>Libellé signature (gauche)</Label>
              <Input
                value={form.signature_left_label}
                onChange={(e) => set("signature_left_label", e.target.value)}
              />
            </div>
            <div>
              <Label>Libellé signature (droite)</Label>
              <Input
                value={form.signature_right_label}
                onChange={(e) => set("signature_right_label", e.target.value)}
              />
            </div>
          </div>
        </section>

        <section className="bg-card rounded-2xl border border-border p-4">
          <h2 className="font-semibold mb-3">Blocs affichés</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {TOGGLES.map((t) => (
              <label
                key={String(t.key)}
                className="flex items-center justify-between gap-3 rounded-xl border border-border p-3"
              >
                <span>
                  <span className="block text-sm font-medium">{t.label}</span>
                  <span className="block text-xs text-muted-foreground">{t.hint}</span>
                </span>
                <Switch
                  checked={Boolean(form[t.key])}
                  onCheckedChange={(c) => set(t.key, c as BulletinTemplate[typeof t.key])}
                />
              </label>
            ))}
          </div>
        </section>

        <section className="bg-card rounded-2xl border border-border p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-semibold">Barème des mentions</h2>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => set("mentions", [...form.mentions, { min: 0, label: "" }])}
            >
              <Plus className="size-4" /> Ajouter
            </Button>
          </div>
          <div className="space-y-2">
            {form.mentions.map((m, i) => (
              <div key={i} className="flex items-center gap-2">
                <span className="text-xs text-muted-foreground w-14">À partir de</span>
                <Input
                  type="number"
                  step="0.5"
                  min={0}
                  max={20}
                  className="w-24"
                  value={m.min}
                  onChange={(e) => {
                    const next = [...form.mentions];
                    next[i] = { ...m, min: Number(e.target.value) };
                    set("mentions", next);
                  }}
                />
                <Input
                  value={m.label}
                  placeholder="Libellé de la mention"
                  onChange={(e) => {
                    const next = [...form.mentions];
                    next[i] = { ...m, label: e.target.value };
                    set("mentions", next);
                  }}
                />
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  onClick={() =>
                    set(
                      "mentions",
                      form.mentions.filter((_, j) => j !== i),
                    )
                  }
                >
                  <Trash2 className="size-4 text-destructive" />
                </Button>
              </div>
            ))}
          </div>
        </section>

        <section className="bg-card rounded-2xl border border-border p-4">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="font-semibold">Appréciations générales</h2>
              <p className="text-xs text-muted-foreground">
                Utilisez <code>(e)</code> pour l'accord au féminin, ex. « brillant(e) ».
              </p>
            </div>
            <div className="flex gap-2">
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() =>
                  set(
                    "appreciations",
                    DEFAULT_BULLETIN_TEMPLATE.appreciations.map((a) => ({ ...a })),
                  )
                }
              >
                <RotateCcw className="size-4" /> Défaut
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => set("appreciations", [...form.appreciations, { min: 0, text: "" }])}
              >
                <Plus className="size-4" /> Ajouter
              </Button>
            </div>
          </div>
          <div className="space-y-2">
            {form.appreciations.map((a, i) => (
              <div key={i} className="flex items-start gap-2">
                <Input
                  type="number"
                  step="0.5"
                  min={0}
                  max={20}
                  className="w-24 mt-1"
                  value={a.min}
                  onChange={(e) => {
                    const next = [...form.appreciations];
                    next[i] = { ...a, min: Number(e.target.value) };
                    set("appreciations", next);
                  }}
                />
                <Textarea
                  rows={2}
                  value={a.text}
                  onChange={(e) => {
                    const next = [...form.appreciations];
                    next[i] = { ...a, text: e.target.value };
                    set("appreciations", next);
                  }}
                />
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="mt-1"
                  onClick={() =>
                    set(
                      "appreciations",
                      form.appreciations.filter((_, j) => j !== i),
                    )
                  }
                >
                  <Trash2 className="size-4 text-destructive" />
                </Button>
              </div>
            ))}
          </div>
        </section>
      </fieldset>
    </div>
  );
}
