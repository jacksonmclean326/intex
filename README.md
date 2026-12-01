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
