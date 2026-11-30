import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { EmailAPIError, sendLovableEmail } from "@lovable.dev/email-js";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const Schema = z.object({
  recipients: z.array(z.string().email()).min(1).max(500),
  subject: z.string().min(1).max(200),
  html: z.string().min(1).max(50000),
  label: z.string().min(1).max(100),
  whatsapp: z.boolean().optional(),
});

// Allowlist sanitizer: keeps only safe presentational tags used by our own
// email templates, and strips any HTML authored by users (teachers, etc.).
// Prevents script/href/style/img injection in parent emails.
const ALLOWED_TAGS = new Set([
  "h2",
  "h3",
  "h4",
  "p",
  "strong",
  "em",
  "b",
  "i",
  "u",
  "br",
  "hr",
  "ul",
  "ol",
  "li",
]);
function sanitizeEmailHtml(html: string): string {
  // 1) drop script/style blocks entirely (including content)
  let out = html.replace(
    /<\s*(script|style|iframe|object|embed|link|meta)\b[\s\S]*?<\s*\/\s*\1\s*>/gi,
    "",
  );
  out = out.replace(/<\s*(script|style|iframe|object|embed|link|meta)\b[^>]*\/?>/gi, "");
  // 2) for every remaining tag, keep it only if in the allowlist; strip all attributes
  out = out.replace(/<\/?\s*([a-zA-Z0-9]+)(\s[^>]*)?>/g, (match, tag: string, _attrs) => {
    const lower = tag.toLowerCase();
    if (!ALLOWED_TAGS.has(lower)) return "";
    const isClosing = /^<\s*\//.test(match);
    return isClosing ? `</${lower}>` : `<${lower}>`;
  });
  // 3) neutralize any stray javascript: or data: URIs that survived
  out = out.replace(/javascript:/gi, "").replace(/data:text\/html/gi, "");
  return out;
}

const SENDER_DOMAIN = "notify.sunujang.online";
const FROM = `Sunujang <noreply@${SENDER_DOMAIN}>`;

export const sendParentNotifications = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => Schema.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase: userClient, userId } = context;

    // Authorize: only admin or teacher may send parent notifications
    const { data: roles, error: rolesErr } = await userClient
      .from("user_roles")
      .select("role")
      .eq("user_id", userId);
    if (rolesErr) throw new Error("Authorization check failed");
    const allowed = (roles ?? []).some(
      (r: { role: string }) => r.role === "admin" || r.role === "teacher",
    );
    if (!allowed) throw new Response("Forbidden", { status: 403 });

    // Établissement de l'expéditeur : sert à cloisonner l'historique des envois
    const { data: profile } = await userClient
      .from("profiles")
      .select("school_id")
      .eq("id", userId)
      .maybeSingle();
    const schoolId = profile?.school_id ?? null;

    const apiKey = process.env.LOVABLE_API_KEY;
    if (!apiKey)
      throw new Error(
        "Le service de mails est indisponible. Republiez l’application puis réessayez.",
      );
    const { supabaseAdmin: supabase } = await import("@/integrations/supabase/client.server");

    // Recipients must belong to the sender's school: parents of its students
    // or its teachers. Arbitrary external addresses are refused.
    if (!schoolId) throw new Response("Forbidden", { status: 403 });
    const [{ data: parentRows }, { data: teacherRows }] = await Promise.all([
      supabase.from("students").select("parent_email").eq("school_id", schoolId),
      supabase.from("teachers").select("email").eq("school_id", schoolId),
    ]);
    const isAdminSender = (roles ?? []).some((r: { role: string }) => r.role === "admin");
    const allowedRecipients = new Set<string>();
    for (const r of (parentRows ?? []) as { parent_email: string | null }[])
      if (r.parent_email) allowedRecipients.add(r.parent_email.trim().toLowerCase());
    if (isAdminSender)
      for (const r of (teacherRows ?? []) as { email: string | null }[])
        if (r.email) allowedRecipients.add(r.email.trim().toLowerCase());
    const outside = data.recipients.filter((r) => !allowedRecipients.has(r.trim().toLowerCase()));
    if (outside.length > 0) {
      throw new Error(
        "Certains destinataires ne font pas partie de votre établissement. Envoi refusé.",
      );
    }

    const safeHtml = sanitizeEmailHtml(data.html);
    const text = safeHtml
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim();

    const logSend = async (
      messageId: string,
      to: string,
      status: "sent" | "suppressed" | "failed",
      errorMessage?: string,
    ) => {
      const { error } = await supabase.from("email_send_log").insert({
        message_id: messageId,
        template_name: data.label,
        recipient_email: to,
        status,
        error_message: errorMessage ? errorMessage.slice(0, 1000) : null,
        metadata: { subject: data.subject, school_id: schoolId },
      });
      if (error) console.error("Failed to log email send", { status, error });
    };

    let queued = 0;
    let failed = 0;
    let suppressed = 0;
    let errorMessage: string | undefined;
    for (const to of data.recipients) {
      const message_id = crypto.randomUUID();
      try {
        await sendLovableEmail(
          {
            to,
            from: FROM,
            sender_domain: SENDER_DOMAIN,
            subject: data.subject,
            html: safeHtml,
            text,
            purpose: "transactional",
            label: data.label,
            idempotency_key: message_id,
          },
          { apiKey, sendUrl: process.env.LOVABLE_SEND_URL },
        );
        queued++;
        await logSend(message_id, to, "sent");
      } catch (error) {
        if (error instanceof EmailAPIError && error.code === "recipient_suppressed") {
          suppressed++;
          errorMessage ??= "Un destinataire est bloqué après désinscription ou refus de réception.";
          await logSend(message_id, to, "suppressed", "Destinataire supprimé (suppression list)");
          continue;
        }
        // Rate limited: wait the advised delay, then retry this recipient once.
        if (error instanceof EmailAPIError && error.status === 429) {
          const waitSeconds = error.retryAfterSeconds ?? 60;
          await new Promise((r) => setTimeout(r, waitSeconds * 1000));
          try {
            await sendLovableEmail(
              {
                to,
                from: FROM,
                sender_domain: SENDER_DOMAIN,
                subject: data.subject,
                html: safeHtml,
                text,
                purpose: "transactional",
                label: data.label,
                idempotency_key: message_id,
              },
              { apiKey, sendUrl: process.env.LOVABLE_SEND_URL },
            );
            queued++;
            await logSend(message_id, to, "sent");
            continue;
          } catch (retryError) {
            failed++;
            errorMessage ??= "La limite d’envoi a été atteinte. Réessayez plus tard.";
            const msg = retryError instanceof Error ? retryError.message : String(retryError);
            await logSend(message_id, to, "failed", msg);
            continue;
          }
        }
        const msg = error instanceof Error ? error.message : String(error);
        failed++;
        errorMessage ??=
          error instanceof EmailAPIError && error.code === "domain_not_verified"
            ? "Le domaine d’envoi n’est pas encore vérifié. Consultez Plus → Emails."
            : error instanceof EmailAPIError && error.code === "emails_disabled"
              ? "L’envoi des mails est désactivé. Consultez Plus → Emails."
              : "Le service de mails a refusé l’envoi. Consultez Plus → Emails pour le détail.";
        await logSend(message_id, to, "failed", msg);
      }
    }
    // ---- Copie WhatsApp aux parents (numéro principal de la fiche élève) ----
    let whatsappSent = 0;
    if (data.whatsapp !== false && schoolId) {
      const { normalizePhone, sendWhatsApp, whatsappConfigured } =
        await import("./whatsapp.server");
      if (whatsappConfigured()) {
        const lower = data.recipients.map((r) => r.toLowerCase());
        const { data: studs } = await supabase
          .from("students")
          .select("parent_email, phone_primary")
          .eq("school_id", schoolId)
          .not("phone_primary", "is", null);
        const phones = new Set<string>();
        for (const s of (studs ?? []) as any[]) {
          if (!s.parent_email || !lower.includes(String(s.parent_email).toLowerCase())) continue;
          const p = normalizePhone(s.phone_primary);
          if (p) phones.add(p);
        }
        const waText = `${data.subject}\n\n${text}`;
        for (const p of phones) {
          const r = await sendWhatsApp({
            to: p,
            body: waText,
            purpose: data.label,
            schoolId,
          });
          if (r.ok) whatsappSent++;
        }
      }
    }
    return {
      queued,
      total: data.recipients.length,
      whatsappSent,
      failed,
      suppressed,
      errorMessage,
    };
  });
