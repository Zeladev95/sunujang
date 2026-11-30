import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export type MentionRule = { min: number; label: string };
export type AppreciationRule = { min: number; text: string };

export type BulletinTemplate = {
  title: string;
  paper_format: "A4" | "A5";
  orientation: "portrait" | "landscape";
  header_note: string | null;
  footer_note: string | null;
  signature_left_label: string;
  signature_right_label: string;
  show_signatures: boolean;
  show_rank: boolean;
  show_class_stats: boolean;
  show_general_appreciation: boolean;
  show_dev_compo: boolean;
  show_mention: boolean;
  show_teacher_comments: boolean;
  mentions: MentionRule[];
  appreciations: AppreciationRule[];
};

export const DEFAULT_BULLETIN_TEMPLATE: BulletinTemplate = {
  title: "Bulletin de notes",
  paper_format: "A4",
  orientation: "portrait",
  header_note: null,
  footer_note: null,
  signature_left_label: "Signature",
  signature_right_label: "Cachet",
  show_signatures: true,
  show_rank: true,
  show_class_stats: true,
  show_general_appreciation: true,
  show_dev_compo: true,
  show_mention: true,
  show_teacher_comments: true,
  mentions: [
    { min: 16, label: "Très bien" },
    { min: 14, label: "Bien" },
    { min: 12, label: "Assez bien" },
    { min: 10, label: "Passable" },
    { min: 8, label: "Insuffisant" },
    { min: 0, label: "Très insuffisant" },
  ],
  appreciations: [
    { min: 16, text: "Excellent trimestre. Élève brillant(e), continuez ainsi !" },
    { min: 14, text: "Très bon trimestre. Travail sérieux et régulier, persévérez." },
    { min: 12, text: "Bon trimestre dans l'ensemble. Des efforts à poursuivre." },
    {
      min: 10,
      text: "Trimestre satisfaisant. Plus de régularité et de rigueur sont attendues.",
    },
    { min: 8, text: "Résultats insuffisants. Un travail plus soutenu est indispensable." },
    {
      min: 0,
      text: "Résultats très insuffisants. Une remise en question s'impose dès maintenant.",
    },
  ],
};

function sortDesc<T extends { min: number }>(list: T[]): T[] {
  return [...list].sort((a, b) => b.min - a.min);
}

export function normalizeTemplate(row: unknown): BulletinTemplate {
  if (!row || typeof row !== "object") return DEFAULT_BULLETIN_TEMPLATE;
  const r = row as Record<string, unknown>;
  const mentions = Array.isArray(r.mentions)
    ? (r.mentions as MentionRule[]).filter((m) => m && typeof m.label === "string")
    : [];
  const appreciations = Array.isArray(r.appreciations)
    ? (r.appreciations as AppreciationRule[]).filter((a) => a && typeof a.text === "string")
    : [];
  return {
    ...DEFAULT_BULLETIN_TEMPLATE,
    ...(r as Partial<BulletinTemplate>),
    title: (r.title as string) || DEFAULT_BULLETIN_TEMPLATE.title,
    mentions: mentions.length ? sortDesc(mentions) : DEFAULT_BULLETIN_TEMPLATE.mentions,
    appreciations: appreciations.length
      ? sortDesc(appreciations)
      : DEFAULT_BULLETIN_TEMPLATE.appreciations,
  };
}

/** Modèle de bulletin de l'établissement courant (avec repli sur le modèle par défaut). */
export function useBulletinTemplate() {
  const q = useQuery({
    queryKey: ["bulletin_template"],
    staleTime: 60_000,
    queryFn: async () => {
      const { data } = await supabase.from("bulletin_templates").select("*").maybeSingle();
      return normalizeTemplate(data);
    },
  });
  return {
    template: q.data ?? DEFAULT_BULLETIN_TEMPLATE,
    loading: q.isPending,
    isCustom: !!q.data && q.isSuccess,
  };
}

export function mentionFor(tpl: BulletinTemplate, noteSur20: number): string {
  if (isNaN(noteSur20)) return "—";
  const rule = sortDesc(tpl.mentions).find((m) => noteSur20 >= Number(m.min));
  return rule?.label ?? "—";
}

export function appreciationFor(
  tpl: BulletinTemplate,
  moy: number,
  gender?: string | null,
): string {
  if (isNaN(moy)) return "—";
  const rule = sortDesc(tpl.appreciations).find((a) => moy >= Number(a.min));
  if (!rule) return "—";
  const isF = gender === "F";
  // Accords simples : "brillant(e)" -> "brillante" / "brillant"
  return rule.text.replace(/\(e\)/g, isF ? "e" : "");
}
