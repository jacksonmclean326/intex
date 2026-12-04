# SRCA Website Handoff Guide

INTEX Fall 2026: Solomon Rise & Care Association

Section 2, Team 1 (2-01): Adam Halliday, Drew Gladwell, Jackson McLean, Ashby Richardson

December 3, 2026

This guide is everything SRCA needs to run the site after we hand it over. Part 1 is for SRCA staff and doesn't need any technical background. Part 2 is the technical README for whoever maintains the code. Part 3 is a runbook with step-by-step fixes for common tasks. Part 4 covers the accounts, costs, and known issues SRCA is taking on. The AWS setup itself is documented in our IS 404 deliverable, so we only summarize it here.

Anything marked *(check)* is a detail to double check against the final version of the site before sign-off.

## Part 1: Admin Guide (for SRCA staff)

### Signing in

1. Go to https://intex.2-01.is404.net and click Sign in.
2. Enter the username and temporary password an admin gave you. The first time, you'll be asked to pick a new password.
3. Set up multi-factor authentication (MFA) by scanning the QR code with an authenticator app like Google Authenticator, Microsoft Authenticator, or Authy. After that, every sign-in asks for the 6-digit code from the app.
4. Admins land on the admin dashboard (/admin). Field staff use the field app (/field).

If you get a new phone or lose your authenticator app, ask an admin to reset your MFA (Part 3, "Reset a staff member's password or MFA").

### Roles

- Admin: manages inquiries and approves field entries before they show up on the public site. Admins can also add staff accounts.
- Field operator: records field entries (visits, people served, business metrics, stories, and photos) from the field app. Field operators can't see the admin pages.

A person can have both roles. Roles are stored in our database, not in Cognito, so changing someone's role is done by an admin (see Part 3).

### Adding a staff member

1. In the admin site, open **Users** *(check)* and click **Add user** *(check)*.
2. Enter their first name, last name, username, and email, and pick their role.
3. The site creates their sign-in account and shows a temporary password. Send it to them privately (not by group text or email thread), and tell them they'll set up MFA on their first sign-in.

### Managing inquiries

Everything submitted through the public inquiry form lands in Inquiries (/admin/inquiries).

- Open an inquiry to see the full message, contact details, inquiry type, pillars of interest, and the page it was sent from.
- Change its status as you work it, and add notes so the next person knows what happened.
- Spam that gets past the Cloudflare bot check can be marked as spam so it stays out of the list.
- If the AI feature drafts a reply, read and edit it before sending. Nothing is ever sent automatically, and if the AI service is down the page still works and you just write the reply yourself.

### Approving field entries

1. In the admin site, open **Field entries** *(check)*. New entries from field staff show as Pending.
2. Open an entry and check the numbers, the note, the location, and the photos. Make sure consent is recorded for every person in a photo or story, and that photos of children have a guardian's consent.
3. Click Approve to let it count toward the public results and map, or Reject if something's wrong. Only approved entries ever show up on the public site.

### Publishing an update

1. In the admin site, open **the page or section you want to change** *(check)*.
2. Make your edits. Changes are saved as a draft first.
3. Click **Publish** *(check)*. The change shows up on the public site right away.

### Exporting the CRM

1. In Inquiries, set any filters you want, then click **Export CSV** *(check)* (admins only).
2. The file downloads to your computer and opens in Excel or Google Sheets. It has contact details in it, so store it somewhere private and delete copies you don't need.

### Donations

Donations go through Stripe. To see donations, issue a refund, or download a report, sign in to the Stripe Dashboard (dashboard.stripe.com) with SRCA's Stripe account. Stripe takes its fee from each donation before paying out to SRCA's bank account.

### Sign-off check

Before SRCA signs off, a staff member with no help from us should be able to do these three things using only this guide:

- Publish an update to the public site.
- Approve a field entry and see it count on the public site.
- Export the CRM to a CSV file.

## Part 2: Technical README

### What it's built with

| Part | What we used |
|---|---|
| Front end | Angular 22 with server-side rendering (SSR) |
| API | Fastify with tRPC (routes look like /api/{router}.{procedure}) |
| Database | PostgreSQL 18.3 on Amazon RDS, accessed with Drizzle ORM |
| Sign-in | Amazon Cognito user pool with MFA, PKCE login from the browser |
| File storage | Amazon S3 (SeaweedFS locally), uploads use presigned URLs |
| Payments | Stripe |
| Bot protection | Cloudflare Turnstile on public forms |
| AI | Google Gemini (3.1 Flash-Lite) for drafting, called only from the server |
| Hosting | AWS Elastic Beanstalk (Node.js 26, Amazon Linux 2023) behind a load balancer |
| Deploys | GitHub Actions on a self-hosted runner inside the VPC |

### Where things are in the repo

- src/app: the Angular front end. Pages are in src/app/pages, route setup is in src/app/app.routes.ts.
- src/server: the API, tRPC routers, and clients for outside services (S3, Stripe, Gemini).
- src/db/schema: the Drizzle table definitions. drizzle/ holds the migration files generated from them.
- src/security.ts: which permissions each role gets.
- src/env.ts: the list of environment variables the app needs. The app won't start if a required one is missing.
- .ebextensions: Elastic Beanstalk settings (environment variables and the HTTP to HTTPS redirect).
- .platform/nginx/conf.d: nginx settings, like the 25 MB upload limit.
- .github/workflows/production.yml: the deploy workflow.

### Running it locally

1. Install Docker Desktop and VS Code with the Dev Containers extension.
2. Clone the repo, open it in VS Code, and choose Reopen in Container. This starts the app container, a PostgreSQL database, and SeaweedFS for file storage.
3. Copy .example.env to .env and fill in the values. Never commit .env.
4. Run these in the container terminal:

```bash
npm install
npm run db:push
npm run db:seed
npm start
```

The site runs at http://localhost:4200. db:push creates the tables in your local database and db:seed fills it with sample data.

### Environment variables

| Variable | What it's for | Where it lives in production |
|---|---|---|
| DATABASE_URL, RDS_USERNAME, RDS_PASSWORD | Database connection | Secrets Manager (intex/db/url, intex/db/app) |
| STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET | Payments | Secrets Manager (intex/stripe) |
| TURNSTILE_SECRET_KEY | Bot check (server side) | Secrets Manager (intex/turnstile) |
| GEMINI_API_KEY | AI drafting | Secrets Manager (intex/gemini) |
| COGNITO_* (5 values) | Sign-in settings | Elastic Beanstalk environment properties |
| TURNSTILE_SITE_KEY | Bot check (browser side, public) | Elastic Beanstalk environment properties |
| GEMINI_MODEL | Which Gemini model to call | Elastic Beanstalk environment properties |
| STORAGE_BUCKET, STORAGE_REGION | S3 bucket for photos | .ebextensions/environment.config |
| SELF_URL, NG_ALLOWED_HOSTS, PORT, NODE_ENV | App basics and allowed host names | .ebextensions/environment.config |

In production, the app gets S3 access from its EC2 instance role, so there are no S3 access keys. Locally, the STORAGE_ENDPOINT and access key variables point at SeaweedFS instead.

### Changing the database

1. Edit the table definitions in src/db/schema.
2. Run npx drizzle-kit generate to create a migration file in drizzle/, and check what it's going to do.
3. Test it locally, then commit the schema change and the migration file together.
4. When the change is deployed, the workflow runs npm run db:migrate against the production database before the new code goes live.

### Deploying

1. Make your change on a feature branch and open a pull request into main. main is protected, so changes can't be pushed to it directly.
2. After the pull request is reviewed and merged, go to the repo's Actions tab, pick the production workflow, and click Run workflow.
3. The self-hosted runner builds the app, runs database migrations, uploads the build to S3, and tells Elastic Beanstalk to deploy it. This takes a few minutes.
4. Check that the environment goes back to Ok and that https://intex.2-01.is404.net/sys/ready returns 200.

The runner is an EC2 instance in a private subnet. If it's stopped, the workflow will sit in Queued until you start it again.

## Part 3: Runbook

Commands below are run in AWS CloudShell (the terminal icon at the top of the AWS console). Anything that touches the database needs a CloudShell VPC environment using the CloudShell security group, because the database isn't reachable from the internet.

### Check if the site is healthy

- Elastic Beanstalk, environment intex-env, should say Ok.
- https://intex.2-01.is404.net/sys/health should return 200. /sys/ready should also return 200, which means the database and S3 are reachable.
- For errors, download Full logs from Elastic Beanstalk and look in web.stdout.log (app) and nginx/error.log (proxy).

### Roll back a bad release

1. Open Elastic Beanstalk, then Applications, intex, Application versions.
2. Select the last version that worked and click Deploy, choosing intex-env.
3. If the bad release also changed the database, talk to the developer before rolling back, since the old code might not match the new tables.

### Change someone's role

In a CloudShell VPC environment, connect to the database and update their row. Use admin, field_operator, or both:

```bash
export DATABASE_URL="$(aws secretsmanager get-secret-value --secret-id intex/db/url --query SecretString --output text)"
psql "${DATABASE_URL/sslmode=no-verify/sslmode=require}"
UPDATE "user" SET roles = '{field_operator}', updated_at = now() WHERE email = 'person@example.com';
```

It should print UPDATE 1. The person should sign out and back in to see the change.

### Reset a staff member's password or MFA

1. Open Amazon Cognito, then User pools, then the SRCA user pool, then Users.
2. Click the person's username.
3. To reset their password, choose Actions, Reset password. To clear their MFA (lost phone), remove their MFA device so they set it up again on their next sign-in.
4. To remove someone who left, disable or delete their user here. Their history in the site stays.

### Change the database password

1. Pick a new strong password for intex_app and change it in the database with ALTER ROLE intex_app WITH PASSWORD '...';
2. In Secrets Manager, update the password field in intex/db/app and the password inside the connection string in intex/db/url. Both have to match.
3. Update the DATABASE_URL secret in GitHub (repo Settings, Secrets and variables, Actions) so migrations keep working.
4. Redeploy or restart the Elastic Beanstalk environment so it picks up the new values.

### Change an API key (Stripe, Turnstile, Gemini)

1. Create the new key in that service's dashboard.
2. In Secrets Manager, open intex/stripe, intex/turnstile, or intex/gemini, choose Retrieve secret value, then Edit, and paste the new value.
3. Restart the Elastic Beanstalk environment (Actions, Restart app server(s)) so it loads the new value.
4. Delete the old key in the service's dashboard once the site is working.

### Restore the database from a backup

1. In RDS, select intex-db and choose Actions, Restore to point in time. Pick a time before the problem happened.
2. Name the new instance (for example intex-db-restored) and keep the same subnet group and the intex-db-sg security group.
3. When it's Available, copy its endpoint and update the host in the intex/db/url secret.
4. Restart the Elastic Beanstalk environment and check that /sys/ready returns 200.
5. Once everything looks right, delete or keep the old instance as a backup.

### Start or stop the deploy runner

In EC2, Instances, select the GitHub runner instance and choose Instance state, Start or Stop. It has to be running to deploy. Stopping it between deploys saves about $30 a month.

### Handle more traffic

Elastic Beanstalk adds servers on its own, up to 4. To raise the limit, go to Configuration, Instance traffic and scaling, and change the maximum. If the database gets slow, change its instance size in RDS under Modify.

### Keep the HTTPS certificate valid

The certificate in AWS Certificate Manager renews itself as long as its validation CNAME record stays in DNS. Don't delete that record.

### Move to SRCA's own domain

The site currently uses intex.2-01.is404.net, which belongs to our class. To switch to a domain SRCA owns:

1. Request a new certificate in AWS Certificate Manager for the new domain and add its validation CNAME at SRCA's DNS provider.
2. Add a CNAME (or alias) record pointing the new domain to the Elastic Beanstalk environment.
3. Attach the new certificate to the load balancer's port 443 listener.
4. Update SELF_URL, NG_ALLOWED_HOSTS, and the redirect host in .ebextensions, and the two COGNITO_*_URI properties.
5. In Cognito, add the new callback and sign-out URLs to the app client. In S3, add the new domain to the bucket's CORS rules.
6. Deploy, then test sign-in, uploads, and the HTTP to HTTPS redirect on the new domain.

### Watch costs

In the AWS Billing console, set up an AWS Budget for about $175 a month with an email alert, so SRCA hears about it if something starts costing more than expected.

## Part 4: Accounts, Costs, and Known Issues

### Accounts SRCA needs to own

| Account | What's in it | What to do at handoff |
|---|---|---|
| AWS | Everything that runs the site | Move it to an SRCA email, turn on MFA for the root user, and give staff their own IAM users |
| GitHub | The code and deploy workflow | Transfer the repo to an SRCA organization and update the repo secrets |
| Stripe | Donations and payouts | Make sure it's SRCA's account and linked to SRCA's bank |
| Google (Gemini) | AI API key and billing | Create the key under an SRCA Google account and swap it in (Part 3) |
| Cloudflare | Turnstile bot check keys | Create keys under an SRCA Cloudflare account and swap them in |
| Domain | Currently a class domain | Buy an SRCA domain and move the site (Part 3) |

### Monthly costs

- AWS: about $118 to $155 a month. The full breakdown and assumptions are in our IS 404 deliverable.
- Stripe: no monthly fee. 2.9% + $0.30 per donation on US cards, or 2.2% + $0.30 if SRCA qualifies for the nonprofit rate.
- Cloudflare Turnstile: free.
- Google Gemini: billed per use. Flash-Lite is one of Google's cheaper models, but SRCA should check current pricing and set a spending cap in Google Cloud.

### Known issues and what isn't finished

- The site doesn't send auto-reply or notification emails. We decided to leave this out. Adding it later would mean Amazon SES with SPF, DKIM, and DMARC on SRCA's own domain.
- The site is on our class's domain, not SRCA's (see "Move to SRCA's own domain").
- The NAT gateway and the database each run in one Availability Zone to save money. If that zone has an outage, the site could be partly down until it recovers. Both can be made Multi-AZ for more money.
- The database subnets have a route to the NAT gateway that the database doesn't need. Removing it would tighten the network a little.
- The deploy runner runs all the time. It's fine, but it should get regular updates or be swapped for GitHub-hosted runners. **Add any app features that aren't finished here.** *(check)*
