# Backend development

The layout follows the Datacube repository.

```
Api/             Api.ts puts the app together from the three layers below
  Presentation/    HTTP: one XxxRoutes.ts for each area
  BusinessLogic/   The club's rules: one XxxService.ts for each area
  DataAccess/      Queries: one XxxRepository.ts for each area
Commands/        One file for each task run by hand or by a deploy: migrate, setRole, createAdmin, sendTestEmail
Configuration/   The only code that reads the environment: shared and API config
Database/        The SQL Server client, and one file of table classes per area in Tables/
Migrations/      Generated schema changes, in versions/
Email/           The SMTP client
Sso/             The Google and Microsoft sign-in client
Tests/           Tests that run against the local database
Utils/           Small helpers
run.ts             Entry point: the web server
```

An external system, such as a payment provider, gets its own top-level folder: `Stripe/StripeClient.ts`, with its record types in `Stripe/Models/`. Its settings go in `Configuration/ApiConfig.ts`.

## The API layers

Each layer calls only the one below it: Presentation → BusinessLogic → DataAccess → `Database/`.

| Layer | Does | Never does |
|---|---|---|
| Presentation | Reads and validates the request, calls a service, turns the result or error into a response | Decides a club rule, or touches the database |
| BusinessLogic | Applies the rules, such as "a full class takes no more bookings". Starts the transaction and calls repositories and external clients | Sees Express, a request or a status code, or writes a query |
| DataAccess | Reads and writes tables with the `EntityManager` it is given | Decides a rule, or starts a transaction |

The service starts the transaction because one action can need several repositories, and they must commit or roll back together. External calls go outside the transaction, because `SqlServerClient` can run it again.

An area with no rules or data, such as `HealthRoutes.ts`, needs only the Presentation layer.

## Rules

- **Configuration is read once, at import.** A missing variable stops the program at start.
- **The migrate path uses `SharedConfig`, never `ApiConfig`**, so migrating needs only the database variables.
- **Migrations own the schema.** Nothing else creates or changes a table.
- **Names are camelCase** in TypeScript and in SQL. Class files and folders are PascalCase.
- **Log with `log` from `Utils/loggingHelpers.ts`**, not `console`. Never log a password, token, cookie, query string, email address or personal detail. Say who by `accountId`. The one exception is `EmailClient`, which logs emailed links at `debug`, a level for development only.
- **Give each `@Column` an explicit `type`.** `tsx` cannot infer it.

## Add a feature

1. Write the table classes in `Database/Tables/<Area>Tables.ts` and list them in `Database/Tables/index.ts`.
2. Generate the migration, read it, then apply it:

       npm run db:typeorm -- migration:generate Migrations/versions/AddMembers
       npm run db:migrate

   Until the site is live, don't add a migration: change the one in `Migrations/versions/` and recreate the local database.

3. Write the queries in `Api/DataAccess/<Area>Repository.ts`.
4. Write the rules in `Api/BusinessLogic/<Area>Service.ts`. It takes the `SqlServerClient` and its repositories in its constructor.
5. Write the endpoints in `Api/Presentation/<Area>Routes.ts`. It takes the service as an argument.
6. Create the repository and service in `Api/Api.ts`, and mount the routes there. `Account*.ts` in each layer is an example.
7. Add `Tests/<area>.test.ts`. `npm test` needs the local database, with migrations applied.

## Account rules worth knowing

- **Only the owner of an email can get into its account.** A password is only ever chosen through an emailed link, so nobody can set one on an address they don't own.
- **A Microsoft email is a claim, not proof.** An organization's admin can set it to anyone's address. So Microsoft never opens an existing account by email, and a new one waits for an emailed confirmation. Google's verified emails are trusted.
- **Personal details are required**, and so is a guardian for anyone under 18. `hasDetails` is false until a person has given all of them, and a service that acts for someone refuses with `detailsRequired` until then. Only admins get other people's.
- **Everyone must sign the waiver** in `Configuration/waiver.ts`, and a guardian signs for a minor. Changing its `version` makes everyone sign again. `waiverSignature` keeps the whole document that each person signed: its exact wording, their answers and their drawings. The same document is a PDF in blob storage, at `waivers/<account id>/<signature id>.pdf`.
- **Everyone starts as a member.** Admins choose who is staff, on the Manage page. An admin is only ever named by command: `npm run account:role` locally, `npm run prod:create-admin` in production.
- **Sign-up and password reset never say whether an email has an account.**
- **The database holds only hashes** of passwords, session cookies and emailed links.
- **Rate limits are counted in memory**, which is right for one server. Running several needs a shared store.
