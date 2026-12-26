# Publishing policies

## Before deployment

- This branch is based on `feat/christmas-new-year-flyers` for the shared email artwork and button.
- Back up the intended database. Apply `scripts/730-policy-publishing.sql` once using your normal SQL console or `psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f scripts/730-policy-publishing.sql`. Never point a test harness at production.
- Prerequisites: the existing `users`, `user_notifications` (028) and legal acceptance (221) migrations. The policy script is additive and re-runnable; it does not publish or send anything.
- The migration runner can mark existing migrations applied without executing them on first bootstrap. **Explicitly apply 730 before deploying; do not assume the build has done it.**
- Until the policy tables exist, public wording and acceptance retain the original `2026-04-26` behavior. Admin writes are disabled. Other database failures are not silently replaced with old legal wording.

## Admin workflow

Only an active super admin can open **Admin → Policies** and perform any action. Create a draft prefilled from the latest publication (the initial pack is a complete extraction of the existing wording).

1. Edit policy titles and section headings/text. Add/remove sections as needed; wording is plain text, never raw HTML.
2. Write the “What changed?” service-notice summary, choose the effective date and whether everyone must accept again.
3. Save. Review the safe policy-page preview and the email preview. Send a draft test to your own signed-in admin email.
4. Review the exact email-recipient count, check the confirmation and publish.
5. Keep the editor open while email batches drain. If interrupted, reopen the published version and choose **Resume pending delivery**. Every active account's in-app notice is created atomically at publication, not delayed by email sending.

Publication makes the wording public immediately. The effective date is a displayed legal date, **not a scheduling control**. A notify-only publication leaves the most recent required acceptance version intact. A required publication re-prompts members without signing them out. Old published versions and the original baseline remain readable via immutable version links. Published text cannot be edited/deleted; changes require a new draft.

## Audience and delivery guarantees

- Service emails include every active, non-deleted registered account with an eligible address, regardless of role, newsletter subscription or notification preference. Syntactically invalid addresses and known internal/reserved placeholders are excluded. Address existence/deliverability cannot be proven from the database.
- In-app notices include active accounts even when they do not yet have a real email.
- The audience/count is fixed in one transaction with a brief `SHARE` lock on `users`; registrations, email changes or suspensions racing publication cannot change the confirmed snapshot. Accounts suspended/deleted before their email send are skipped.
- `(policy_id, user_id)` is unique. Concurrent resumes claim pending recipients using `FOR UPDATE SKIP LOCKED`. A repeated publish cannot create a second in-app notice or second outbox.
- The outbox claims one recipient immediately before sending. Only **pending** rows resume. `sent` means the configured transport confirmed acceptance, not that an inbox received the message.
- A **sending** row left by interruption has an uncertain outcome. A **failed** row had no delivery confirmation. Neither is automatically resent. Review the provider logs using the policy/user identity before any manual action. Do not reset these rows to pending just to “try again”: the first mail may already have been accepted.
- Keyed Resend requests use its native idempotency key. Keyed SMTP uses one attempt and no cross-provider failover. SMTP cannot guarantee exactly-once inbox delivery across an interrupted acknowledgement; this is an explicit limit, not hidden behind a retry.

No scheduled campaigns or production messages are triggered by deploying the branch or applying its migration. Only the admin's publish/resume action sends service notices; the test action sends solely to that admin.

## Reproducible local verification

Install Postgres and Chromium dependencies in a disposable environment. Use only a local database named `policy_test`.

```sh
npm install --prefix /tmp/policy-harness pg playwright
/tmp/policy-harness/node_modules/.bin/playwright install chromium
# Create a fresh local policy_test DB and a local role (your disposable credentials).
export POLICY_TEST_DATABASE_URL='postgresql://LOCAL_ROLE:LOCAL_PASSWORD@127.0.0.1/policy_test'
psql "$POLICY_TEST_DATABASE_URL" -v ON_ERROR_STOP=1 -f tests/policy/seed.sql
psql "$POLICY_TEST_DATABASE_URL" -v ON_ERROR_STOP=1 -f scripts/028-user-notifications.sql
psql "$POLICY_TEST_DATABASE_URL" -v ON_ERROR_STOP=1 -f scripts/221-legal-acceptance.sql
psql "$POLICY_TEST_DATABASE_URL" -v ON_ERROR_STOP=1 -f scripts/730-policy-publishing.sql
node --test tests/policy/postgres.test.cjs
node tests/policy/local-services.cjs
```

In another shell, start the real app with fake-only credentials. The preload adapts the fake Neon HTTP host to real local Postgres and captures Resend HTTP requests in a local mail sink; it is not production application code.

```sh
DATABASE_URL='postgresql://fixture:unused@ep-policy-db.test/policy_test' \
POLICY_LOCAL_HARNESS=throwaway \
NODE_OPTIONS="--require $PWD/tests/policy/local-preload.cjs" \
EMAIL_PROVIDER=resend RESEND_API_KEY=throwaway-sink-only \
NEXT_PUBLIC_APP_URL=http://localhost:3000 npx next dev -p 3000 -H 0.0.0.0
```

Then:

```sh
node tests/policy/browser-e2e.cjs
npx -y tsx@4.21.0 --test tests/policy/*.test.ts tests/policy-public.test.tsx lib/policy-email.test.ts
```

The browser uses seeded sessions through the app's real authentication checks, not mocked APIs. It exercises missing migration, role/CSRF denial, editing, preview, test mail, confirmed publication, interruption/resume concurrency, acceptance/audit, safe rendering, immutable versions and notify-only publication. Phone/desktop screenshots and delivered HTML are written to `/tmp/policy-proof`. Email screenshots use the actual HTML accepted by the local sink and this branch's image assets in Chromium; they are **not** Gmail/Outlook/iOS Mail inbox proof. OAuth/password/captcha sign-in and real provider delivery are intentionally not exercised.
