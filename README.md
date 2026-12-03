# INTEX project

This project is for section 2 team 1

## Local development

The devcontainer runs the app alongside local PostgreSQL and a SeaweedFS S3-compatible
file service. Their data is stored in Docker volumes and is separate from AWS resources.

1. Copy `.example.env` to `.env`. The local database and storage credentials in the
   example are for development only; do not use them outside your machine.
2. In VS Code, run **Dev Containers: Reopen in Container**. This starts the app,
   database, and file services. From the repository root, you can also start the services
   with `docker compose --env-file .env -f .devcontainer/compose.yaml up -d`.
3. In the devcontainer terminal, run `npm run db:push` to create/update the local database
   schema, then `npm start` to run the app.

The app reaches PostgreSQL at `db:5432` and S3 storage at `file:8333` from inside the
Compose network. Port `8333` is also published on the host for local S3 clients.
With `ENVIRONMENT=dev` and no `COGNITO_*` settings, the app shows a local user picker.
That picker signs into a user in the local database and is unavailable in other
environments. It lists records from the configured database, so never point this
development setup at production data. Configure a separate Cognito dev pool if you need
to test real sign-in.

## GitHub Actions setup

The test workflow runs formatting, lint, build, and unit tests. It does not need
repository secrets, AWS access, or a database. It uses a GitHub-hosted
`ubuntu-latest` runner with Node.js 26; no self-hosted runner configuration is
required.

The deployment workflow requires these repository **Actions secrets** in
**Settings → Secrets and variables → Actions**:

| Secret                  | Description                                                                       |
| ----------------------- | --------------------------------------------------------------------------------- |
| `AWS_ACCESS_KEY_ID`     | AWS access key for the deployment identity.                                       |
| `AWS_SECRET_ACCESS_KEY` | Secret key for that AWS identity.                                                 |
| `AWS_REGION`            | AWS region containing the deployment bucket and Elastic Beanstalk environment.    |
| `EB_APPLICATION_NAME`   | Elastic Beanstalk application name.                                               |
| `EB_ENVIRONMENT_NAME`   | Elastic Beanstalk environment to update.                                          |
| `EB_DEPLOY_BUCKET`      | S3 bucket for Elastic Beanstalk application version bundles.                      |
| `DATABASE_URL`          | PostgreSQL connection string used by the deployment workflow to apply migrations. |

The deployment identity needs permission to upload bundles to the deployment
bucket and create/update Elastic Beanstalk application versions and environments.
The deployment workflow applies checked-in Drizzle migrations with
`npm run db:migrate` before updating Elastic Beanstalk. Review and commit each
migration before deploying; migrations run before the app rollout, so schema
changes should remain compatible with the currently running app if deployment
later fails.

The deployment workflow builds with Node.js 26. The Elastic Beanstalk environment
must also be moved to the **Node.js 26 AL2023** platform branch; changing the CI
version does not change the runtime of an existing environment. Rebuild the
devcontainer after changing its Node.js base image.

The workflow uses a self-hosted runner labeled `linux` and `build` because the
production database is private. The runner must have network access to the
database (for example, run it in the database VPC and allow its security group
to connect on PostgreSQL's port). The runner is not needed for Elastic Beanstalk
or S3 access by themselves; those AWS API calls can run on a GitHub-hosted
runner. If database access is later provided securely to GitHub-hosted runners,
the deployment job can switch to `ubuntu-latest`.

Configure these application environment variables in the Elastic Beanstalk environment (they are runtime configuration, not workflow secrets):

- `COGNITO_ISSUER_URL` — user pool issuer, such as `https://cognito-idp.us-east-1.amazonaws.com/us-east-1_example`.
- `COGNITO_CLIENT_ID` — public app client ID. Configure the Cognito app client without a client secret and enable Authorization Code grant with PKCE.
- `COGNITO_DOMAIN` — Cognito hosted UI domain, including `https://`.
- `COGNITO_REDIRECT_URI` — app callback URL, ending in `/auth/callback`, registered with the Cognito app client.
- `COGNITO_LOGOUT_URI` — post-logout URL registered with the Cognito app client.

The app database `user` rows must be provisioned with each user's Cognito `sub`; the server uses that value to find app roles and permissions. A valid Cognito login without a matching app user will not authorize API access.

## Online donations (Stripe)

The Donate buttons open `/donate`, where a donor picks a one-time or monthly
amount and finishes on Stripe's hosted checkout page. Stripe then calls
`POST /api/stripe/webhook`, which records each successful payment in the
`donation` table (`checkout.session.completed` and
`checkout.session.async_payment_succeeded` for one-time gifts, `invoice.paid`
for every monthly charge). Payments from outside this site are ignored. Admins
with `manage_inquiries` see gifts at `/admin/donations`, and the home page
Donors stat counts unique emails across donor inquiries and online gifts.

Set `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET`. Without them the site runs
normally and `/donate` reports that online donations are unavailable. To test
locally with test-mode keys, run
`stripe listen --forward-to localhost:4000/api/stripe/webhook` and use the
`whsec_...` secret it prints.

## Field app

Open `/field` as a user with `make_field_changes`. Select a project and report
type to reveal the relevant participant or business tools. Staff can record
project visits, people served, business metrics, stories, coordinates, photos,
and consent. Participant codes can be issued offline and reused; online search
supports name, username, and email. New employees are proposed with a report.

Use **Save draft** for incomplete work or **Submit for review** for a complete
report. Both save to this device first. Submitted reports upload automatically
when the app is open and connected, with a retry every 30 seconds. Keep the app
open until **Waiting to upload** is empty. Interrupted photos retry in full;
stable report and photo IDs prevent duplicate records. Permanent validation
failures return the affected report to editable drafts without blocking others.
Confirmed uploads release their local photo blobs to conserve phone storage.

**Submitted reports → View report** shows the server copy, including consent
and private photos. Photos download only when requested. Staff cannot edit a
submitted report; a returned report can be loaded on another device and submitted
as a correction. Concurrent edits to the same local draft require saving a copy
or loading the saved version.

### Install and work offline

Offline launch requires a production build served over HTTPS (localhost also
works): `npm run build`, then `npm run start:prod`. `npm start` uses development
mode and does not install the service worker. Sign in and open the field app
online before leaving coverage so projects, employee rosters, and application
files can be cached. Install through the browser's app-install menu on Android,
or **Share → Add to Home Screen** on iPhone. An authenticated device can reopen
the field app offline for seven days after its latest successful online session.
After that, reconnect and sign in; saved drafts remain on the device. Browser
storage must remain enabled and must not be cleared while reports are waiting.

The map uses bundled Solomon Islands coastlines, so placing a point does not
require downloading map tiles. Staff can also use device GPS or enter exact
coordinates. Photos are resized to a maximum dimension of 1,280 pixels and saved
as JPEG before local storage and upload. The production build prepares Brotli
and gzip assets, which Fastify serves without per-request compression work.

### Review integration and data

Apply migrations with `npm run db:migrate`. The field app's migration
(`field_app_consent_participants`) runs after the reviewer and project thumbnail
migrations and only adds tables and columns: consent, withdrawal links,
participant identity, quarter-hour work time, and correction links.

Field reports arrive as `pending` and are reviewed at `/admin/field-reports`
(requires `approve_field_changes`). The review page shows recorded consent,
participant counts, and whether a report corrects an earlier one, and loads
pending photos through the reviewer's sign-in. Saving there records the
reviewing user in `reviewer_id`. Employee proposals are linked through
`field_entry_employee`; only after approval should an administrator add approved
employees to the project's `project_employee` roster. Staff cannot approve their
own submissions through the field procedures.

`worked_minutes` stores multiples of 15 and `monthly_revenue` stores USD cents,
for every report including seed data. The review page edits them as hours and
dollars, and the public project page converts them before display. Older reports
that only have whole `hours` remain available as a fallback. The private participant directory is never
returned by public results. Approved totals count distinct participant codes and
employee IDs, with the latest reporting date as the as-of date. Approved
corrections hide their predecessor from public queries; a pending or rejected
correction leaves the published predecessor visible.

The public impact map shows one pin per project/business, using its latest
approved reporting date, then upload time to break a date tie. An older visit
uploaded later does not replace a newer reported location. Projects with
approved business metrics retain the business classification on the map.

Each report requires a group representative's named and dated verbal consent.
Photos and stories also require a separate record for every person identified;
children require a guardian. `/consent-withdrawal` sends single-use, one-hour
confirmation links to the email recorded with the consent. Configure
`EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_USER`, and `EMAIL_PASSWORD`, plus the correct
public `SELF_URL`. No consent email is sent until someone requests withdrawal.
If no email was recorded, an administrator must handle the request. Withdrawal
removes the affected public content, including access through photo URLs.
Production email-domain authentication and delivery still need deployment setup.

### Field acceptance check

With the devcontainer's local PostgreSQL and SeaweedFS services running:

```sh
npm run build
npx playwright install --with-deps chromium
npm run test:field
```

The check refuses database or storage hosts other than the local `db` and `file`
services. It creates an isolated schema, bucket, synthetic staff accounts, and
local SMTP capture server, then removes those fixtures. It does not email real
people or change existing app records. Port 4399 must be free.

It tests ten photo reports in airplane mode, interrupted uploads and lost
responses, private attachments, participant registration and deduplication,
employee proposals, correction on a second device, consent withdrawal, responsive
overflow, and a throttled cold load. Review transitions are set directly in
the isolated database rather than through the review page. Screenshots are saved under the system temporary directory in
`intex-field-audit` (override with `FIELD_TEST_ARTIFACTS`). Set `FIELD_AXE_SCRIPT`
to a local `axe.min.js` file to include automated WCAG checks. Chromium emulation
does not replace physical low-cost Android and Safari/iOS testing.

Known issue: on the check's throttled profile (400 ms latency, 400 kbps, 6x CPU
slowdown) a first, uncached load of `/field` transfers about 200 KB and becomes
readable in roughly 5.5–6.2 seconds, above the 5-second target. Most of that is
downloading the main bundle. After the first online visit, the installed service
worker serves the app from the device.
