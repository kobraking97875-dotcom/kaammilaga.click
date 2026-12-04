# KaamMilega backend upgrade

This package adds real database-backed features to the existing Supabase project without dropping existing tables.

## Included
- SQL migration: candidate applications, resume metadata, employer verification requests, job alert subscriptions, RLS, and private Storage buckets.
- Supabase Edge Function: sends matching job-alert emails through Resend.
- Updated HTML: adds an application action and candidate/employer backend panels.

## Step 1 — Back up first
In Supabase Dashboard, create a database backup or export the current schema before applying changes.

## Step 2 — Apply SQL
Open Supabase Dashboard → SQL Editor → New query.
Paste `supabase/kaammilega_backend_upgrade.sql` and run it.
The SQL is additive; it creates new tables and policies and does not delete existing data.

## Step 3 — Deploy the email function
Install the Supabase CLI and link your existing project (`cvlinhjhyxuntbbxrrxq`), then run:
```bash
supabase functions deploy notify-job-alerts
supabase secrets set RESEND_API_KEY=YOUR_RESEND_API_KEY
supabase secrets set ALERT_FROM_EMAIL="KaamMilega <verified-sender@your-domain>"
supabase secrets set JOB_WEBHOOK_SECRET=MAKE_A_LONG_RANDOM_SECRET
```
`SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are normally available to Edge Functions. Never put the service-role key in HTML/JavaScript.

In Supabase Dashboard → Database → Webhooks, create a webhook:
- Table: `public.jobs`
- Event: INSERT
- Type: Supabase Edge Function
- Function: `notify-job-alerts`
- Add header `Authorization: Bearer YOUR_JOB_WEBHOOK_SECRET`

The sender domain must be verified in Resend. Until that is done, email delivery is not active.

## Step 4 — Publish the HTML
Upload `KaamMilega_Professional_Updated.html` to the website's hosting repository as the site's `index.html` (keep a backup of the previous file first).

## Important
- The browser-side Supabase publishable key is intended to be public; access is protected by RLS. Do not expose a service-role key.
- Employer verification submissions are **pending review**. This package does not automatically certify a company as genuine; an administrator must inspect documents and approve/reject requests.
- Resume files are private and limited to PDF/DOC/DOCX up to 5 MB.
- Test with a separate candidate account and employer account before announcing the features.
- The existing site has its own schema and legacy scripts. This migration intentionally adds new tables only; it does not alter the existing `jobs`, `profiles`, or payment tables.
