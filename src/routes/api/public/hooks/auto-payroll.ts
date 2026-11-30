import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";
import { loadContext, computeOne } from "@/lib/payroll.functions";

// Called by pg_cron on the 25th of each month at 03:00.
// Generates DRAFT payslips for the current month for all active teachers.
export const Route = createFileRoute("/api/public/hooks/auto-payroll")({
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

        // Use period parameter if supplied, else current month
        let year: number;
        let month: number;
        try {
          const body = (await request.json().catch(() => ({}))) as {
            year?: number;
            month?: number;
          };
          const now = new Date();
          year = body.year ?? now.getFullYear();
          month = body.month ?? now.getMonth() + 1;
        } catch {
          const now = new Date();
          year = now.getFullYear();
          month = now.getMonth() + 1;
        }

        try {
          const { data: schools, error: schoolsErr } = await supabase.from("schools").select("id");
          if (schoolsErr) throw new Error(schoolsErr.message);

          let count = 0;
          for (const school of (schools ?? []) as { id: string }[]) {
            const { data: teachers, error } = await supabase
              .from("teachers")
              .select("id, full_name, monthly_salary, school_id")
              .eq("school_id", school.id)
              .eq("is_active", true);
            if (error) throw new Error(error.message);
            if (!teachers?.length) continue;

            let ctx;
            try {
              ctx = await loadContext(supabase, year, month, school.id);
            } catch {
              continue; // établissement sans paramètres de paie
            }

            let schoolCount = 0;
            for (const t of teachers as {
              id: string;
              full_name: string;
              monthly_salary: number | null;
              school_id: string;
            }[]) {
              const payslip = await computeOne(supabase, t, year, month, ctx);
              const { error: upErr } = await supabase
                .from("payslips")
                .upsert(
                  { ...payslip, school_id: school.id, generated_at: new Date().toISOString() },
                  { onConflict: "teacher_id,period_year,period_month" },
                );
              if (!upErr) schoolCount++;
            }
            count += schoolCount;

            // Notify this school's admins only
            const { data: adminIds } = await supabase.rpc("school_admin_ids", {
              _school_id: school.id,
            });
            const ids = (adminIds ?? []) as string[];
            if (ids.length > 0 && schoolCount > 0) {
              await supabase.from("notifications").insert(
                ids.map((uid) => ({
                  user_id: uid,
                  title: "Paie générée automatiquement",
                  body: `${schoolCount} bulletin(s) brouillon pour ${String(month).padStart(2, "0")}/${year} — à finaliser.`,
                  link: "/hr/payroll",
                  type: "info",
                })),
              );
            }
          }

          return Response.json({ ok: true, year, month, count });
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
