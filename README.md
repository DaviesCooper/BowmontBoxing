# Bowmont Boxing Club

- `frontend/`: React site (Vite)
- `backend/`: Express API, which also serves the built site in production. See [Development](backend/Documentation/Development.md) for its layout and how to add to it.

## Run locally

Copy `.env.example` to `.env`, then run everything in Docker at http://localhost:3000:

    docker compose up --build

For live reload, run only the database and file storage in Docker, and the frontend and backend in their own terminals. The site is then at http://localhost:5173.

    docker compose up -d db-init storage
    cd backend && npm install && npm run db:migrate && npm run dev
    cd frontend && npm install && npm run dev

No email is sent locally: take the sign-up and password reset links from the backend's log. The backend does not start without `SMTP_USER` and `SMTP_PASSWORD`, but made-up values are fine. It also needs `STORAGE_CONNECTION_STRING`, which `.env.example` sets to the local storage container.

## Accounts

People can sign up with Google, Microsoft or an email and password, and staff can create accounts for others from the Manage tab.

**Google and Microsoft.** Register an app with each, and set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `MICROSOFT_CLIENT_ID` and `MICROSOFT_CLIENT_SECRET`. A button shows only when its settings are there. Register these redirect addresses, once for each `SITE_URL` you use (`http://localhost:5173`, `http://localhost:3000` and the live site):

    <SITE_URL>/api/auth/sso/google/callback
    <SITE_URL>/api/auth/sso/microsoft/callback

For Microsoft, choose accounts in any organization and personal accounts, and add the optional `email` claim to the ID token. Its client secret expires, so note the date.

**Email.** Emails go through any SMTP server. For the club's Google Workspace:

1. Choose the mailbox that sends, and turn on 2-Step Verification for it.
2. Create an App Password for it at <https://myaccount.google.com/apppasswords>.
3. Set `SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=465`, `SMTP_USER` (the mailbox) and `SMTP_PASSWORD` (the App Password, without spaces).
4. In `backend/`, run `npm run email:test -- you@example.org`.

Changing the mailbox's Google password cancels its App Passwords, so make a new one after that.

**Personal details.** By law the club must have everyone's address, date of birth and sex. It also needs an emergency contact, and a guardian for anyone under 18. Nobody can use their account before they give all of these. Only admins can see them. An Excel export holds all of it, so keep those files safe and delete them after use.

**Waiver.** Everyone must also sign the club's waiver before they can use their account, and a guardian signs for anyone under 18. They fill in its blanks and draw their initials and signature. **The waiver is a placeholder.** Before going live, put the real one in `backend/Configuration/waiver.ts` (its text, blanks, clauses to initial and signatures) and change its `version`, which makes everyone sign again. Each signed waiver is saved as a PDF in Azure Blob Storage, so old ones stay as they were signed. Admins can download them from the Manage tab, one by one or as a zip. Deleting a user deletes their signed waivers too.

**Roles.** Everyone starts as a member. Admins see, export and delete users on the Manage tab, and choose who is staff. Staff can create accounts for others, and admins can do that too.

Admins are only named by command. Locally, have the person sign up on the site, then run this in `backend/` (`staff` or `member` instead of `admin` undoes it):

    npm run account:role -- you@example.org admin

In production, this creates the account too. It shows which database it will change, asks first, then prints a link to choose the password:

    npm run prod:create-admin -- you@example.org "Your Name"

It reads `.env.production` in the root of the repo, which git ignores. Use the same values as the App Service:

    SITE_URL=https://the-live-site
    DATABASE_HOST=your-server.database.windows.net
    DATABASE_NAME=bowmont
    DATABASE_USER=
    DATABASE_PASSWORD=
    STORAGE_CONNECTION_STRING=
    SMTP_USER=
    SMTP_PASSWORD=

The Azure SQL server's firewall must allow your computer, and the site must be deployed for the link to work.

## Logs

Locally, `docker compose logs -f app`. On App Service, turn on container logging, then use **Log stream**.

Each request writes one line with a `requestId`, which is on every other line about that request and in its `X-Request-Id` response header. `LOG_LEVEL` is `debug` locally and `info` in production. `debug` also shows sign-up, invite and password reset links, so never use it in production: anyone who can read the log could use them.

## Deploy

`.github/workflows/docker-deploy.yml` builds the image, pushes it to Azure Container Registry, applies database migrations and releases it to App Service. It is started by hand for now; the live site still deploys through the Static Web Apps workflow.

It needs, in GitHub:

- Variables: `ACR_NAME`, `AZURE_WEBAPP_NAME`, `DATABASE_HOST`, `DATABASE_NAME`
- Secrets: `DATABASE_MIGRATION_USER`, `DATABASE_MIGRATION_PASSWORD`, for a login that can change the schema
- Secrets: `AZURE_CLIENT_ID`, `AZURE_TENANT_ID`, `AZURE_SUBSCRIPTION_ID`, for an identity that trusts this repo's `main` branch, can push to the registry and can deploy the web app

And on the App Service (Linux container):

- Settings: `DATABASE_HOST`, `DATABASE_NAME`, `DATABASE_USER`, `DATABASE_PASSWORD`, `WEBSITES_PORT=3000`, `TRUSTED_PROXY_HOPS=1`, `SITE_URL` (the site's https address), `STORAGE_CONNECTION_STRING` (from **Access keys** on an Azure storage account), and the email and SSO settings below
- A managed identity that can pull from the registry
- Health check path: `/api/health`

The Azure SQL server's firewall must allow the App Service and the GitHub Actions runner that applies migrations.
