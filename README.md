# Bowmont Boxing Club

- `frontend/`: React site (Vite)
- `backend/`: Express API, which also serves the built site in production. See [Development](backend/Documentation/Development.md) for its layout and how to add to it.

## Run locally

Copy `.env.example` to `.env`, then run everything in Docker at http://localhost:3000:

    docker compose up --build

For live reload, run only the database in Docker, and the frontend and backend in their own terminals. The site is then at http://localhost:5173.

    docker compose up -d db-init
    cd backend && npm install && npm run db:migrate && npm run dev
    cd frontend && npm install && npm run dev

Emails, such as sign-up links, are written to the backend's log instead of being sent.

## Accounts

People can sign up with Google, Microsoft or an email and password, and staff can create accounts for others from their account page.

**Google and Microsoft.** Register an app with each, and set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `MICROSOFT_CLIENT_ID` and `MICROSOFT_CLIENT_SECRET`. A button shows only when its settings are there. Register these redirect addresses, once for each `SITE_URL` you use (`http://localhost:5173`, `http://localhost:3000` and the live site):

    <SITE_URL>/api/auth/sso/google/callback
    <SITE_URL>/api/auth/sso/microsoft/callback

For Microsoft, choose accounts in any organization and personal accounts, and add the optional `email` claim to the ID token. Its client secret expires, so note the date.

**Email.** Create an Azure Communication Services resource with an email domain, and set `EMAIL_CONNECTION_STRING` and `EMAIL_SENDER`. `EMAIL_MODE` must be `azure`, which is the default, or left out.

**The first staff member.** Sign up on the site, then run this in `backend/`:

    npm run account:role -- you@example.org staff

On Azure SQL, use the query editor in the portal instead:

    UPDATE account SET role = 'staff' WHERE email = 'you@example.org'

## Logs

Locally, `docker compose logs -f app`. On App Service, turn on container logging, then use **Log stream**.

Each request writes one line with a `requestId`, which is on every other line about that request and in its `X-Request-Id` response header. `LOG_LEVEL=debug` shows more.

## Deploy

`.github/workflows/docker-deploy.yml` builds the image, pushes it to Azure Container Registry, applies database migrations and releases it to App Service. It is started by hand for now; the live site still deploys through the Static Web Apps workflow.

It needs, in GitHub:

- Variables: `ACR_NAME`, `AZURE_WEBAPP_NAME`, `DATABASE_HOST`, `DATABASE_NAME`
- Secrets: `DATABASE_MIGRATION_USER`, `DATABASE_MIGRATION_PASSWORD`, for a login that can change the schema
- Secrets: `AZURE_CLIENT_ID`, `AZURE_TENANT_ID`, `AZURE_SUBSCRIPTION_ID`, for an identity that trusts this repo's `main` branch, can push to the registry and can deploy the web app

And on the App Service (Linux container):

- Settings: `DATABASE_HOST`, `DATABASE_NAME`, `DATABASE_USER`, `DATABASE_PASSWORD`, `WEBSITES_PORT=3000`, `TRUSTED_PROXY_HOPS=1`, `SITE_URL` (the site's https address), and the email and SSO settings below
- A managed identity that can pull from the registry
- Health check path: `/api/health`

The Azure SQL server's firewall must allow the App Service and the GitHub Actions runner that applies migrations.
