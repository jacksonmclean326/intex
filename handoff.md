# SRCA Website Handoff Guide

INTEX Fall 2026: Solomon Rise & Care Association

Section 2, Team 1 (2-01): Adam Halliday, Drew Gladwell, Jackson McLean, Ashby Richardson

December 3, 2026

This guide is everything SRCA needs to run the site after we hand it over. Part 1 is the admin guide for SRCA staff and doesn't need any technical background. Part 2 is a runbook with step-by-step fixes for common tasks. Part 3 covers the accounts, costs, and known issues SRCA is taking on. The technical README for whoever maintains the code is README.md in the code repository, and the AWS setup itself is documented in our IS 404 deliverable, so we only summarize it here.

## Part 1: Admin Guide (for SRCA staff)

### Signing in

1. When an admin adds you, you get an email invitation with a temporary password. Your username is your email address.
2. Go to https://intex.2-01.is404.net and click **Staff Login** at the top of the page.
3. Enter your email and the temporary password. The first time, you'll be asked to pick a new password.
4. Set up multi-factor authentication (MFA) by scanning the QR code with an authenticator app like Google Authenticator, Microsoft Authenticator, or Authy. After that, every sign-in asks for the 6-digit code from the app.
5. Admins land on the admin site (/admin), which opens on Inquiries. Field staff use the field app at https://intex.2-01.is404.net/field, which can be installed to a phone's home screen and works offline.

If you get a new phone or lose your authenticator app, ask whoever manages SRCA's AWS account to reset your MFA (Part 2, "Reset a staff member's password or MFA").

### Roles

- Admin: manages inquiries, reviews field reports, manages projects and businesses, edits public pages, adds staff, and creates newsletters.
- Field operator: records field reports (visits, people served, business metrics, stories, and photos) from the field app. Field operators can't see the admin site.

A person can have both roles. Roles are stored in the site's database, not in Cognito, and are changed on the Users page (below). An admin can also give someone a single extra permission without a whole role, using **Additional permissions** when editing a user.

### Adding, changing, or removing a staff member

1. In the admin site, open **Users** and click **Add user**.
2. Enter their first name, last name, and email, and pick their role(s). Click **Save user**.
3. The site creates their sign-in account, and Cognito emails them the invitation and temporary password. Tell them to expect it and that they'll set up MFA on their first sign-in.
4. To change someone's name, email, roles, or permissions, click the pencil icon on their row. They should sign out and back in to see role changes.
5. To remove someone who left, click the trash icon on their row. This deletes both their site account and their sign-in account. You can't delete your own account.

### Managing inquiries

Everything submitted through the public inquiry form lands in **Inquiries** (/admin/inquiries).

- Use the boxes at the top of each column to filter by year, search text, email, type, and status.
- Click the eye icon to see the full inquiry: message, contact details, inquiry type, pillars of interest, and the page it was sent from.
- In that window, change the status (Pending, Contacted, or Spam no contact), add internal notes so the next person knows what happened, and save.
- Click **Reply by email** (or the envelope icon on the row) to open your own email app with the person's address filled in. The site doesn't send email itself.
- Inquiries still Pending after 5 days get an **Overdue** tag and sort to the top.
- The public form uses a Cloudflare bot check and limits repeat submissions. If spam still gets through, set its status to Spam no contact or delete it with the trash icon.

### Approving field reports

1. In the admin site, open **Field reports**. Filter by review status to see the Pending ones.
2. Click the pencil icon to check the numbers, the note, the location, and the photos. Make sure consent is recorded for every person in a photo or story, and that photos of children have a guardian's consent. You can fix mistakes here before approving.
3. Click **Accept** to let it count toward the public results and map, or **Reject** if something's wrong. Only accepted reports ever show up on the public site.

### Managing projects and businesses

Open **Projects** in the admin site. Use **New project** (or **New business** when viewing job creation) to add one, and the pencil icon to edit an existing one.

### Publishing an update

1. Sign in as an admin and go to the public page you want to change: Home, About, Get involved, Our work, or one of the pillar pages.
2. Click **Edit page** in the bar at the top of the page and make your changes.
3. Click **Preview** to see how it will look, then **Save changes**. The change shows up on the public site right away, so preview before saving.

### Exporting the CRM

1. In Inquiries, set any filters you want, then click **Export filtered CSV** (admins only).
2. The file downloads to your computer and opens in Excel or Google Sheets. It has contact details in it, so store it somewhere private and delete copies you don't need.
3. Every export is recorded in the **Audit log** with your name, the time, the filters, and how many rows were exported. If the site can't record the export, it won't download; try again in a moment.

### Audit log

Open **Audit log** in the admin site (admins only) to see who changed or exported what. It lists the 500 most recent entries, newest first. Use the boxes at the top to search by staff member or filter by action.

- Every change made from the admin site or the field app is recorded: inquiry edits and deletes, field report edits, reviews, and deletes, projects, users, page saves, newsletter drafts and sends, and submitted field reports.
- Each entry shows who did it, when, what kind of action it was, and the ID of the record it changed. For some actions it also shows the new status or roles.
- It never stores what was typed (messages, notes, names in a record), so the log doesn't copy anyone's personal information.
- Entries can't be edited or deleted from the site.

### Sending a newsletter

1. In the admin site, open **Generate Newsletter**.
2. Pick the report period (From and To). The page shows the date of the last newsletter, how many people opted in, and the accepted field reports for that period.
3. Click **Generate AI draft**. Gemini writes a draft from the accepted reports. Consent names, emails, and phone numbers are removed before anything goes to Gemini. If Gemini is down, the page shows an error and you can write the newsletter yourself in the same box.
4. Read and edit the subject and body. Nothing is sent automatically.
5. Click **Open email app**. Your email app opens with the draft and every opted-in recipient in BCC. Send it from there.
6. Back on the page, click **Mark as sent** so the next newsletter knows where to pick up.

### Donations

Donations go through Stripe. A list of donations (date, donor, project, frequency, amount) is at https://intex.2-01.is404.net/admin/donations. It isn't in the admin menu yet, so bookmark it. To issue a refund, manage monthly donations, or download a report, sign in to the Stripe Dashboard (dashboard.stripe.com) with SRCA's Stripe account. Stripe takes its fee from each donation before paying out to SRCA's bank account.

### Consent withdrawal

Anyone can withdraw consent for a story or photo at https://intex.2-01.is404.net/consent-withdrawal. If no email was recorded when consent was given, they'll need to contact SRCA staff instead.

### Sign-off check

Before SRCA signs off, a staff member with no help from us should be able to do these three things using only this guide:

- Publish an update to the public site.
- Accept a field report and see it count on the public site.
- Export the CRM to a CSV file.

## Part 2: Runbook

Commands below are run in AWS CloudShell (the terminal icon at the top of the AWS console). Anything that touches the database needs a CloudShell VPC environment using the CloudShell security group, because the database isn't reachable from the internet.

### Check if the site is healthy

- Elastic Beanstalk, environment intex-env, should say Ok. Its load balancer health check uses /sys/health.
- https://intex.2-01.is404.net/sys/health should return 200. /sys/ready should also return 200, which means the database and S3 are reachable.
- For errors, download Full logs from Elastic Beanstalk and look in web.stdout.log (app) and nginx/error.log (proxy).

### Deploy a new release

1. Make sure the GitHub runner EC2 instance is running (see "Start or stop the deploy runner").
2. In GitHub, open the repo's Actions tab, choose **Deploy to AWS Elastic Beanstalk**, and click **Run workflow** on main.
3. The workflow builds the site, applies any database migrations, then uploads and deploys the new version to Elastic Beanstalk.
4. When it finishes, check that the environment is Ok and /sys/ready returns 200.

The workflow reads these repo secrets (Settings, Secrets and variables, Actions): DATABASE_URL, AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, AWS_REGION, EB_APPLICATION_NAME, EB_ENVIRONMENT_NAME, and EB_DEPLOY_BUCKET.

### Roll back a bad release

1. Open Elastic Beanstalk, then Applications, intex, Application versions.
2. Select the last version that worked and click Deploy, choosing intex-env.
3. The deploy workflow applies database migrations before deploying, so if the bad release changed the database, talk to the developer before rolling back, since the old code might not match the new tables.

### Change someone's role

Use the Users page in the admin site (Part 1). If no admin can sign in at all, connect to the database from a CloudShell VPC environment and update the role directly. Use admin, field_operator, or both:

```bash
export DATABASE_URL="$(aws secretsmanager get-secret-value --secret-id intex/db/url --query SecretString --output text)"
psql "${DATABASE_URL/sslmode=no-verify/sslmode=require}"
UPDATE "user" SET roles = '{admin}', updated_at = now() WHERE email = 'person@example.com';
```

It should print UPDATE 1. The person should sign out and back in to see the change.

### Look further back in the audit log

The admin page shows the 500 most recent entries. For older history, connect to the database as in "Change someone's role" and run, for example:

```sql
SELECT created_at, actor_name, action, record_id, details
FROM audit_log
WHERE created_at >= '2027-01-01'
ORDER BY created_at DESC;
```

If a change is saved but its audit entry fails to write, the change still goes through and the server log (web.stdout.log) shows "Audit log write failed". CSV exports are stricter: they're refused unless the entry is saved.

### Reset a staff member's password or MFA

1. Open Amazon Cognito, then User pools, then the SRCA user pool, then Users.
2. Click the person's username (their email).
3. To reset their password, choose Actions, Reset password. To clear their MFA (lost phone), remove their MFA device so they set it up again on their next sign-in.

To remove someone completely, use the trash icon on the Users page instead, which removes them from both the site and Cognito.

### Change the database password

1. Pick a new strong password for intex_app and change it in the database with ALTER ROLE intex_app WITH PASSWORD '...';
2. In Secrets Manager, update the password field in intex/db/app and the password inside the connection string in intex/db/url. Both have to match.
3. Update the DATABASE_URL secret in GitHub (repo Settings, Secrets and variables, Actions) so migrations keep working.
4. Redeploy or restart the Elastic Beanstalk environment so it picks up the new values.

### Change an API key or setting (Stripe, Turnstile, Gemini)

The site reads these from Elastic Beanstalk environment properties: STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET, TURNSTILE_SITE_KEY, TURNSTILE_SECRET_KEY, and GEMINI_API_KEY. Sensitive values are stored in Secrets Manager and the property holds a reference to the secret. Less sensitive values are stored as plain text in the property itself.

1. Create the new key in that service's dashboard.
2. In Elastic Beanstalk, open intex-env, then Configuration, then Updates, monitoring, and logging, and find the property under Environment properties.
3. If the value is a Secrets Manager reference (an ARN starting with arn:aws:secretsmanager), open that secret in Secrets Manager, choose Retrieve secret value, then Edit, and paste the new value. Then restart the environment (Actions, Restart app server(s)) so it loads the new value.
4. If the value is plain text, edit it in place and click Apply. Elastic Beanstalk restarts the app on its own.
5. Delete the old key in the service's dashboard once the site is working.

For Stripe, the webhook endpoint in the Stripe Dashboard is https://intex.2-01.is404.net/api/stripe/webhook, and STRIPE_WEBHOOK_SECRET has to be that endpoint's signing secret. Gemini uses gemini-3.1-flash-lite by default and falls back to gemini-3.8-flash. To change the models, set GEMINI_MODEL or GEMINI_FALLBACK_MODEL the same way.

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
4. In the code, update SELF_URL, NG_ALLOWED_HOSTS, COGNITO_REDIRECT_URI, and COGNITO_LOGOUT_URI in .ebextensions/environment.config, and the redirect Host in .ebextensions/alb-http-to-https-redirection.config.
5. In Cognito, add the new callback and sign-out URLs to the app client. In S3, add the new domain to the bucket's CORS rules. In Stripe, update the webhook endpoint URL.
6. Deploy, then test sign-in, uploads, donations, and the HTTP to HTTPS redirect on the new domain.

### Watch costs

In the AWS Billing console, set up an AWS Budget for about $175 a month with an email alert, so SRCA hears about it if something starts costing more than expected.

## Part 3: Accounts, Costs, and Known Issues

### Accounts SRCA needs to own

| Account         | What's in it                  | What to do at handoff                                                                       |
| --------------- | ----------------------------- | ------------------------------------------------------------------------------------------- |
| AWS             | Everything that runs the site | Move it to an SRCA email, turn on MFA for the root user, and give staff their own IAM users |
| GitHub          | The code and deploy workflow  | Transfer the repo to an SRCA organization and update the repo secrets                       |
| Stripe          | Donations and payouts         | Make sure it's SRCA's account and linked to SRCA's bank                                     |
| Google (Gemini) | AI API key and billing        | Create the key under an SRCA Google account and swap it in (Part 2)                         |
| Cloudflare      | Turnstile bot check keys      | Create keys under an SRCA Cloudflare account and swap them in (Part 2)                      |
| Domain          | Currently a class domain      | Buy an SRCA domain and move the site (Part 2)                                               |

### Monthly costs

- AWS: about $118 to $155 a month. The full breakdown and assumptions are in our IS 404 deliverable.
- Stripe: no monthly fee. 2.9% + $0.30 per donation on US cards, or 2.2% + $0.30 if SRCA qualifies for the nonprofit rate.
- Cloudflare Turnstile: free.
- Google Gemini: billed per use, and only used when an admin generates a newsletter draft. Flash-Lite is one of Google's cheaper models, but SRCA should check current pricing and set a spending cap in Google Cloud.

### Known issues and what isn't finished

- The site doesn't send email itself: no auto-replies to people who submit inquiries and no notifications to staff. Staff reply and send newsletters from their own email app. The only automatic email is Cognito's sign-in invitation. Adding site email later would mean Amazon SES with SPF, DKIM, and DMARC on SRCA's own domain.
- AI is only used for newsletter drafts. Inquiry triage and AI-drafted inquiry replies weren't built.
- Page edits go live as soon as they're saved. There's no draft or approval step and no version history, so preview before saving.
- Inquiry statuses are Pending, Contacted, and Spam no contact. There's no owner assignment or extra contacts per inquiry yet.
- The Overdue tag counts 5 calendar days, not 5 business days.
- Setting an inquiry to Spam no contact doesn't stop that person from submitting again.
- The Donations page works but isn't linked in the admin menu, so it's only reachable by its address (/admin/donations).
- The site is on our class's domain, not SRCA's (see "Move to SRCA's own domain").
- The NAT gateway and the database each run in one Availability Zone to save money. If that zone has an outage, the site could be partly down until it recovers. Both can be made Multi-AZ for more money.
- The database subnets have a route to the NAT gateway that the database doesn't need. Removing it would tighten the network a little.
- The deploy runner is a self-hosted EC2 instance. It runs migrations because it can reach the private database, so it needs regular OS updates. Swapping it for GitHub-hosted runners would need another way to run migrations.
