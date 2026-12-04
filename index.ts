// Supabase Edge Function: notify-job-alerts
// Deploy with: supabase functions deploy notify-job-alerts
// Required secrets: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, RESEND_API_KEY
// Invoke from a Database Webhook on INSERT to public.jobs, sending the row as JSON.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405, headers: cors });

  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const resendKey = Deno.env.get("RESEND_API_KEY");
  if (!url || !serviceKey || !resendKey) {
    return new Response(JSON.stringify({ error: "Server secrets are not configured." }), {
      status: 500, headers: { ...cors, "Content-Type": "application/json" },
    });
  }

  const auth = req.headers.get("Authorization") || "";
  const expected = Deno.env.get("JOB_WEBHOOK_SECRET");
  if (expected && auth !== `Bearer ${expected}`) {
    return new Response(JSON.stringify({ error: "Unauthorized webhook." }), {
      status: 401, headers: { ...cors, "Content-Type": "application/json" },
    });
  }

  try {
    const payload = await req.json();
    const job = payload.record || payload;
    if (!job?.id || !job?.title || !job?.city) {
      return new Response(JSON.stringify({ error: "Expected a job row with id, title and city." }), {
        status: 400, headers: { ...cors, "Content-Type": "application/json" },
      });
    }
    if (job.status !== "active") {
      return new Response(JSON.stringify({ sent: 0, skipped: true, reason: "Job is not active." }), {
        headers: { ...cors, "Content-Type": "application/json" },
      });
    }

    const supabase = createClient(url, serviceKey);
    const { data: alerts, error } = await supabase
      .from("job_alert_subscriptions")
      .select("email,skill,city")
      .eq("is_active", true);
    if (error) throw error;

    const title = String(job.title);
    const city = String(job.city);
    const category = String(job.category || "");
    const matches = (alerts || []).filter((a) =>
      (!a.city || city.toLowerCase().includes(String(a.city).toLowerCase())) &&
      (!a.skill || `${title} ${category}`.toLowerCase().includes(String(a.skill).toLowerCase()))
    );
    const recipients = [...new Set(matches.map((a) => String(a.email).trim().toLowerCase()).filter(Boolean))].slice(0, 100);
    if (!recipients.length) {
      return new Response(JSON.stringify({ sent: 0 }), { headers: { ...cors, "Content-Type": "application/json" } });
    }

    const result = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${resendKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: Deno.env.get("ALERT_FROM_EMAIL") || "KaamMilega <alerts@kaammilaga.click>",
        to: recipients,
        subject: `New job matching your alert: ${title}`,
        html: `<p>A new job may match your saved alert.</p><h2>${escapeHtml(title)}</h2><p>${escapeHtml(category)} · ${escapeHtml(city)}</p><p>${escapeHtml(String(job.salary || "Salary not specified"))}</p><p><a href="https://kaammilaga.click/">Open KaamMilega to view the listing</a></p><p>Never pay an advance fee to get a job. Verify the employer and job details before sharing documents.</p>`,
      }),
    });
    const responseText = await result.text();
    if (!result.ok) throw new Error(`Resend error: ${responseText}`);
    return new Response(JSON.stringify({ sent: recipients.length }), {
      headers: { ...cors, "Content-Type": "application/json" },
    });
  } catch (error) {
    return new Response(JSON.stringify({ error: String(error?.message || error) }), {
      status: 500, headers: { ...cors, "Content-Type": "application/json" },
    });
  }
});

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[c] || c));
}
