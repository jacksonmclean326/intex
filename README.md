# INTEX project

## GitHub Actions setup

Configure the following repository **Actions secrets** in **Settings → Secrets and variables → Actions**. The test and deployment workflows both use the AWS credentials and region.

| Secret                  | Used by      | Description                                                                                                                               |
| ----------------------- | ------------ | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `AWS_ACCESS_KEY_ID`     | Test, deploy | AWS access key for the CI/deployment identity.                                                                                            |
| `AWS_SECRET_ACCESS_KEY` | Test, deploy | Secret key for that AWS identity.                                                                                                         |
| `AWS_REGION`            | Test, deploy | AWS region containing the S3 bucket and Elastic Beanstalk environment.                                                                    |
| `TEST_DATABASE_URL`     | Test         | PostgreSQL connection string for an isolated CI database. `drizzle-kit push` changes its schema, so do not point this at production data. |
| `STORAGE_ENDPOINT`      | Test         | S3 endpoint URL, for example `https://s3.us-east-1.amazonaws.com` for the `us-east-1` region.                                             |
| `STORAGE_BUCKET`        | Test         | S3 bucket used by CI.                                                                                                                     |
| `EB_APPLICATION_NAME`   | Deploy       | Elastic Beanstalk application name.                                                                                                       |
| `EB_ENVIRONMENT_NAME`   | Deploy       | Elastic Beanstalk environment to update.                                                                                                  |
| `EB_DEPLOY_BUCKET`      | Deploy       | S3 bucket for Elastic Beanstalk application version bundles.                                                                              |

The AWS identity needs access to the CI bucket and test database network as appropriate, and permission to upload deployment bundles and create/update Elastic Beanstalk application versions and environments. The workflows also require self-hosted GitHub Actions runners labeled `linux`, `test` and `linux`, `build`, respectively.

Configure these application environment variables in the Elastic Beanstalk environment (they are runtime configuration, not workflow secrets):

- `COGNITO_ISSUER_URL` — user pool issuer, such as `https://cognito-idp.us-east-1.amazonaws.com/us-east-1_example`.
- `COGNITO_CLIENT_ID` — public app client ID. Configure the Cognito app client without a client secret and enable Authorization Code grant with PKCE.
- `COGNITO_DOMAIN` — Cognito hosted UI domain, including `https://`.
- `COGNITO_REDIRECT_URI` — app callback URL, ending in `/auth/callback`, registered with the Cognito app client.
- `COGNITO_LOGOUT_URI` — post-logout URL registered with the Cognito app client.

The app database `user` rows must be provisioned with each user's Cognito `sub`; the server uses that value to find app roles and permissions. A valid Cognito login without a matching app user will not authorize API access.
