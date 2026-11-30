import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const SignupSchema = z.object({
  email: z.string().trim().email().max(255),
  password: z.string().min(8).max(128),
  phone: z.string().trim().min(6).max(25),
  full_name: z.string().trim().min(1).max(120),
  school_code: z.string().trim().max(60).optional(),
  school_name: z.string().trim().max(160).optional(),
});

/**
 * Inscription avec code de validation envoyé par WhatsApp.
 * Crée le compte (non confirmé) et envoie le code à 6 chiffres sur WhatsApp.
 */
export const signupWithWhatsApp = createServerFn({ method: "POST" })
  .inputValidator((i: unknown) => SignupSchema.parse(i))
  .handler(async ({ data }) => {
    const { normalizePhone, sendWhatsApp, recentSendCount, whatsappConfigured } =
      await import("./whatsapp.server");
    if (!whatsappConfigured()) throw new Error("L'envoi WhatsApp n'est pas configuré.");
    const phone = normalizePhone(data.phone);
    if (!phone) throw new Error("Numéro WhatsApp invalide (ex : 77 123 45 67).");
    if ((await recentSendCount(phone, "signup_code")) >= 3)
      throw new Error("Trop de demandes. Réessayez dans une heure.");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: link, error } = await supabaseAdmin.auth.admin.generateLink({
      type: "signup",
      email: data.email,
      password: data.password,
      options: {
        data: {
          full_name: data.full_name,
          phone,
          ...(data.school_code ? { school_code: data.school_code } : {}),
          ...(data.school_name ? { school_name: data.school_name } : {}),
        },
      },
    });
    if (error) throw new Error(error.message);
    const code = link.properties?.email_otp;
    if (!code) throw new Error("Impossible de générer le code.");
    if (link.user?.id) {
      await supabaseAdmin
        .from("profiles")
        .update({ phone } as any)
        .eq("id", link.user.id);
    }
    const res = await sendWhatsApp({
      to: phone,
      purpose: "signup_code",
      body: `Sunujang : votre code de validation d'inscription est ${code}. Il expire bientôt, ne le partagez avec personne.`,
    });
    if (!res.ok) {
      const e = res.error ?? "";
      if (e.includes("572002") || e.includes("21608"))
        throw new Error(
          "Ce numéro n'est pas encore autorisé par le compte WhatsApp d'essai. Utilisez l'email ou contactez l'administrateur.",
        );
      if (e.includes("21654") || e.includes("63016"))
        throw new Error(
          "Ce numéro doit d'abord rejoindre le service WhatsApp de l'école (message « join … »). Utilisez l'email en attendant.",
        );
      throw new Error("Échec de l'envoi WhatsApp. Vérifiez le numéro.");
    }
    return { sent: true };
  });

/**
 * Mot de passe oublié : envoie un code de réinitialisation sur le WhatsApp
 * enregistré du compte. Réponse toujours générique (pas de fuite de comptes).
 */
export const requestPasswordCodeWhatsApp = createServerFn({ method: "POST" })
  .inputValidator((i: unknown) => z.object({ email: z.string().trim().email().max(255) }).parse(i))
  .handler(async ({ data }) => {
    const { normalizePhone, sendWhatsApp, recentSendCount, whatsappConfigured } =
      await import("./whatsapp.server");
    if (!whatsappConfigured()) throw new Error("L'envoi WhatsApp n'est pas configuré.");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: profile } = await supabaseAdmin
      .from("profiles")
      .select("id, phone, school_id")
      .ilike("email", data.email)
      .maybeSingle();
    const phone = normalizePhone((profile as any)?.phone);
    if (!profile || !phone) return { sent: true };
    if ((await recentSendCount(phone, "password_code")) >= 3) return { sent: true };

    const { data: link, error } = await supabaseAdmin.auth.admin.generateLink({
      type: "recovery",
      email: data.email,
    });
    const code = link?.properties?.email_otp;
    if (error || !code) return { sent: true };
    await sendWhatsApp({
      to: phone,
      purpose: "password_code",
      schoolId: (profile as any).school_id,
      body: `Sunujang : votre code de réinitialisation du mot de passe est ${code}. Si vous n'êtes pas à l'origine de cette demande, ignorez ce message.`,
    });
    return { sent: true };
  });
