import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export type PayslipTemplate = {
  title: string;
  primary_color: string | null;
  show_logo: boolean;
  show_school_info: boolean;
  show_ident: boolean;
  show_bases: boolean;
  show_cumuls: boolean;
  show_signatures: boolean;
  signature_left_label: string;
  signature_right_label: string;
  header_note: string | null;
  footer_note: string | null;
  net_label: string;
  net_sub_note: string;
  legal_note: string;
  convention_label: string;
  round_net: boolean;
};

export const DEFAULT_PAYSLIP_TEMPLATE: PayslipTemplate = {
  title: "Bulletin de Paie",
  primary_color: null,
  show_logo: true,
  show_school_info: true,
  show_ident: true,
  show_bases: true,
  show_cumuls: true,
  show_signatures: true,
  signature_left_label: "Signature employeur",
  signature_right_label: "Signature employé (Lu et approuvé)",
  header_note: null,
  footer_note: null,
  net_label: "Net à payer",
  net_sub_note: "Arrondi à la centaine inférieure • Règlement: Virement / Caisse",
  legal_note: "Conforme aux cotisations sociales du Sénégal (IPRES, IPM, IRPP, TRIMF)",
  convention_label: "C.C. Enseignement",
  round_net: true,
};

export function normalizePayslipTemplate(row: unknown): PayslipTemplate {
  if (!row || typeof row !== "object") return DEFAULT_PAYSLIP_TEMPLATE;
  const r = row as Record<string, unknown>;
  return {
    ...DEFAULT_PAYSLIP_TEMPLATE,
    ...(r as Partial<PayslipTemplate>),
    title: (r.title as string) || DEFAULT_PAYSLIP_TEMPLATE.title,
    net_label: (r.net_label as string) || DEFAULT_PAYSLIP_TEMPLATE.net_label,
    signature_left_label:
      (r.signature_left_label as string) || DEFAULT_PAYSLIP_TEMPLATE.signature_left_label,
    signature_right_label:
      (r.signature_right_label as string) || DEFAULT_PAYSLIP_TEMPLATE.signature_right_label,
  };
}

/** Modèle de bulletin de paie de l'établissement courant (repli sur le modèle par défaut). */
export function usePayslipTemplate() {
  const q = useQuery({
    queryKey: ["payslip_template"],
    staleTime: 60_000,
    queryFn: async () => {
      const { data } = await supabase.from("payslip_templates").select("*").maybeSingle();
      return normalizePayslipTemplate(data);
    },
  });
  return {
    template: q.data ?? DEFAULT_PAYSLIP_TEMPLATE,
    loading: q.isPending,
  };
}
