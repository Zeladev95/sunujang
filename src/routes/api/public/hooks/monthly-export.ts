import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";
import { EmailAPIError, sendLovableEmail } from "@lovable.dev/email-js";

// Called by pg_cron on the 1st of each month at 04:00.
// Exports accounting + school data as CSV to the `exports` bucket and
// notifies admins (in-app + managed email when configured).
export const Route = createFileRoute("/api/public/hooks/monthly-export")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        // Scheduled-job only: the caller must present the server-side service credential.
        const expected = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
        const auth = request.headers.get("authorization") ?? "";
        const token = auth.replace(/^Bearer\s+/i, "");
        if (!expected || token !== expected) {
          return new Response("Unauthorized", { status: 401 });
        }

        const url = process.env.SUPABASE_URL!;
        const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
        const supabase = createClient(url, serviceKey, {
          auth: { autoRefreshToken: false, persistSession: false },
        });

        try {
          const now = new Date();
          const periodLabel = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;

          const tables = [
            "students",
            "classes",
            "teachers",
            "student_payments",
            "payment_installments",
            "payslips",
            "grades",
            "attendance_records",
            "teacher_attendance",
            "meal_payments",
          ];

          const { data: schools, error: schoolsErr } = await supabase
            .from("schools")
            .select("id, name");
          if (schoolsErr) throw new Error(schoolsErr.message);

          let totalFiles = 0;
          let emailsSent = 0;
          let emailsFailed = 0;
          let emailsSuppressed = 0;

          for (const school of (schools ?? []) as { id: string; name: string }[]) {
            const folder = `auto/${school.id}/${periodLabel}-${Date.now()}`;
            const uploaded: { name: string; path: string; rows: number }[] = [];

            for (const t of tables) {
              const { data, error } = await supabase
                .from(t)
                .select("*")
                .eq("school_id", school.id)
                .limit(50000);
              if (error) continue;
              const csv = toCsv(data ?? []);
              const path = `${folder}/${t}.csv`;
              const { error: upErr } = await supabase.storage
                .from("exports")
                .upload(path, new Blob([csv], { type: "text/csv" }), {
                  contentType: "text/csv",
                  upsert: true,
                });
              if (!upErr) uploaded.push({ name: t, path, rows: (data ?? []).length });
            }

            await supabase.storage.from("exports").upload(
              `${folder}/manifest.json`,
              new Blob([
                JSON.stringify(
                  {
                    generated_at: new Date().toISOString(),
                    period: periodLabel,
                    school: school.name,
                    files: uploaded,
                  },
                  null,
                  2,
                ),
              ]),
              { contentType: "application/json", upsert: true },
            );
            totalFiles += uploaded.length;

            // Notify this school's admins only
            const { data: adminIds } = await supabase.rpc("school_admin_ids", {
              _school_id: school.id,
            });
            const ids = (adminIds ?? []) as string[];
            if (ids.length === 0) continue;

            const { data: adminProfiles } = await supabase
              .from("profiles")
              .select("id, email")
              .in("id", ids);
            const adminRows = ((adminProfiles ?? []) as { id: string; email: string | null }[]).map(
              (p) => ({ user_id: p.id, email: p.email }),
            );

            await supabase.from("notifications").insert(
              adminRows.map((a) => ({
                user_id: a.user_id,
                title: "Sauvegarde mensuelle disponible",
                body: `${uploaded.length} fichier(s) — période ${periodLabel}`,
                link: "/exports",
                type: "success",
              })),
            );

            const filesList = await Promise.all(
              uploaded.slice(0, 20).map(async (f) => {
                const { data } = await supabase.storage
                  .from("exports")
                  .createSignedUrl(f.path, 60 * 60 * 24);
                return { ...f, url: data?.signedUrl ?? "" };
              }),
            );

            const html = `
              <h2>Sauvegarde mensuelle — ${escapeHtml(periodLabel)}</h2>
              <p>${escapeHtml(school.name)} — ${uploaded.length} fichier(s) générés automatiquement. Liens valables 24 h :</p>
              <ul>
                ${filesList
                  .map(
                    (f) =>
                      `<li><strong>${escapeHtml(f.name)}</strong> (${f.rows} lignes) — <a href="${escapeHtml(f.url)}">Télécharger</a></li>`,
                  )
                  .join("")}
              </ul>
              <p>Vous pouvez retrouver l'ensemble des exports dans <strong>Historique exports</strong>.</p>
            `;
            const text = `Sauvegarde mensuelle ${periodLabel} — ${uploaded.length} fichiers.`;

            const apiKey = process.env.LOVABLE_API_KEY;
            for (const a of adminRows) {
              if (!a.email) continue;
              if (!apiKey) {
                emailsFailed++;
                console.error(
                  "Monthly export email unavailable: LOVABLE_API_KEY is not configured",
                );
                continue;
              }
              const message_id = crypto.randomUUID();
              const logSend = async (
                status: "sent" | "suppressed" | "failed",
                errorMessage?: string,
              ) => {
                const { error } = await supabase.from("email_send_log").insert({
                  message_id,
                  template_name: "monthly-backup",
                  recipient_email: a.email,
                  status,
                  error_message: errorMessage ? errorMessage.slice(0, 1000) : null,
                  metadata: {
                    subject: `[${school.name}] Sauvegarde mensuelle ${periodLabel}`,
                    school_id: school.id,
                  },
                });
                if (error) console.error("Failed to log email send", { status, error });
              };
              try {
                await sendLovableEmail(
                  {
                    to: a.email,
                    from: "Sunujang <noreply@notify.sunujang.online>",
                    sender_domain: "notify.sunujang.online",
                    subject: `[${school.name}] Sauvegarde mensuelle ${periodLabel}`,
                    html,
                    text,
                    purpose: "transactional",
                    label: "monthly-backup",
                    idempotency_key: `monthly-backup-${periodLabel}-${a.user_id}`,
                  },
                  { apiKey, sendUrl: process.env.LOVABLE_SEND_URL },
                );
                emailsSent++;
                await logSend("sent");
              } catch (error) {
                if (error instanceof EmailAPIError && error.code === "recipient_suppressed") {
                  emailsSuppressed++;
                  await logSend("suppressed", "Destinataire supprimé (suppression list)");
                  continue;
                }
                const msg = error instanceof Error ? error.message : String(error);
                emailsFailed++;
                await logSend("failed", msg);
              }
            }
          }

          return Response.json({
            ok: true,
            period: periodLabel,
            files: totalFiles,
            emailsSent,
            emailsFailed,
            emailsSuppressed,
          });
        } catch (e: any) {
          return new Response(JSON.stringify({ error: e?.message ?? "error" }), {
            status: 500,
            headers: { "Content-Type": "application/json" },
          });
        }
      },
    },
  },
});

function toCsv(rows: Record<string, unknown>[]): string {
  if (rows.length === 0) return "";
  const cols = Array.from(
    rows.reduce<Set<string>>((s, r) => {
      Object.keys(r).forEach((k) => s.add(k));
      return s;
    }, new Set()),
  );
  const header = cols.join(",");
  const body = rows
    .map((r) =>
      cols
        .map((c) => {
          const v = r[c];
          if (v == null) return "";
          let s = typeof v === "object" ? JSON.stringify(v) : String(v);
          // Neutralize spreadsheet formulas in stored text.
          if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
          return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
        })
        .join(","),
    )
    .join("\n");
  return `${header}\n${body}`;
}

function escapeHtml(s: string): string {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}
