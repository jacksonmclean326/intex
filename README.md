# INTEX

## Run locally

The easiest setup uses VS Code Dev Containers and Docker. Install both, clone this repo, then:

1. Copy `.example.env` to `.env` in the project root.
2. In VS Code, run **Dev Containers: Reopen in Container** and wait for setup to finish. This starts PostgreSQL and local file storage and installs dependencies.
3. In the container terminal, run:

   ```sh
   npm run db:push
   npm run db:seed
   npm start
   ```

4. Open <http://localhost:4200>. Choose a user in the local sign-in picker.

The example environment connects the app to local services. Keep it local; do not use production data or credentials. Seeding resets the local database and loads demo site data and users.

## Technical overview

- **Frontend:** Angular builds two applications: the main site and a separate `/field` app, which supports offline field reporting.
- **Backend and data:** A Node.js/Fastify server provides the API. PostgreSQL stores application data; local development uses Docker PostgreSQL and SeaweedFS for S3-compatible file storage.
- **External services:** Cloudflare Turnstile helps protect public inquiry forms, Stripe processes online donations, and Gemini can draft newsletter content. These integrations are optional for local startup.
- **Authentication and hosting:** Amazon Cognito handles production sign-in. The local dev user picker works without Cognito. The production app runs on AWS Elastic Beanstalk behind its AWS load balancer.
- **GitHub Actions:** The test workflow installs dependencies, checks formatting and lint, builds both apps, and runs unit tests. The manually triggered deployment workflow builds the app, applies database migrations, then uploads and deploys a bundle to Elastic Beanstalk. It uses a self-hosted runner with database access.

### Without VS Code Dev Containers

Install Docker and Node.js 26, copy `.example.env` to `.env`, then start the services from the repo root:

```sh
docker compose --env-file .env -f .devcontainer/compose.yaml up -d
npm ci
npm run db:push
npm run db:seed
npm start
```

Run the npm commands inside the app container if running outside the devcontainer, since the example database and storage hostnames (`db` and `file`) are only available on the Compose network.

## Optional integrations

The app runs without external credentials. Online donations need Stripe test keys (`STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET`) in `.env`; local webhook testing also needs the Stripe CLI. Real sign-in needs a Cognito development pool. See `.example.env` for the available settings.
