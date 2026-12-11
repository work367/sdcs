# LeadPulse21 native CRM

The main **CRM workspace** is a working LeadPulse21 module. It does not embed or impersonate HubSpot, Zoho, Salesforce or other providers. The original comparison dataset remains a legacy read-only reference endpoint and a separate Django package.

## Functions

- Contacts: create, edit, search, filter, paginate, delete and export CSV. International phone numbers are unique; a stored phone number does not establish WhatsApp availability.
- Imports: add a discovered contact through **Add to CRM**, import the device's discovery list, import the saved live sample, or upload a contacts CSV. Imports run in batches of 100, skip phone duplicates, and preserve existing CRM records. Closing an import stops subsequent batches; completed batches remain saved.
- Deals: create/edit/delete deals, link a contact, assign owner labels, set values and expected close dates, move stages with drag-and-drop or a keyboard-accessible selector.
- Pipelines: create, rename and delete empty pipelines. Each pipeline uses New, Qualified, Proposal, Won and Lost stages. Currency is fixed while deals exist. Dashboard values remain grouped by currency; weighted forecasts use stage probabilities.
- Tasks: create/edit/delete tasks, link contacts/deals, set priorities, assignee labels and due dates, mark complete and reopen. Task overdue checks use the server's UTC date.
- Notes: add, edit and delete notes attached to a contact or deal.
- Activity: database triggers record record changes, stage moves, task completion and note changes. Note contents are not copied into activity messages.

## Persistence and access

Production binds Cloudflare D1 as `CRM_DB`. Migrations live in `migrations/`. The existing PIN session protects all `/api/crm/*` endpoints. Cross-origin writes are rejected, inputs are bounded/validated, and SQL values use bound parameters. Contact, deal, task and note edits/deletes check version numbers to prevent overwriting concurrent changes.

Everyone with the workspace PIN shares the same CRM. Owner/assignee labels are organizational fields, not separate accounts or permissions. The system does not send email or WhatsApp messages automatically. Contact links open a composition screen for the operator.

Deleting a contact removes its notes but retains linked deals and tasks with the contact association cleared. Deleting a deal removes its notes but retains tasks. Activity history remains for review. Details show the latest 100 linked notes/tasks/deals; the main contact/deal/task views support pagination. Exports include at most 10,000 filtered contacts. Browser discovery storage is independent of CRM database records.

## Development

Use Node.js 22.13+ and run commands from the repository root. The Node server creates `.data/crm.sqlite` and applies included migrations once. This data directory is ignored by Git. The usual environment PIN verifier and session secret are still required for access. Tests use isolated SQLite databases with the same migrations; production uses the native D1 binding.

`npm run test:crm` runs relational CRUD, uniqueness, conflict, import, search/filter, CSV, currency, task-date, note, deletion, origin/session and database-reopen checks. `npm run test:whatsapp` retains the original application checks.

For Cloudflare deployment, preserve existing secret/rate-limit/KV bindings and bind `CRM_DB` to the database in `wrangler.jsonc`. Apply migrations before deploying code that requires them. The initial database contains a single empty sales pipeline and no sample contacts, deals or tasks.

## API

Protected routes: `/api/crm/dashboard`, `/pipelines`, `/contacts`, `/deals`, `/tasks`, `/notes`, `/activity`, `/import`. Lists use `items`, `total`, `page` and `limit` (maximum 100). Single records use `/<id>`. Creates use POST, edits PATCH and deletes DELETE with JSON bodies. Record edits/deletes require `version`; notes require exactly one linked contact or deal. CSV export is GET `/api/crm/contacts/export` and respects contact search/status filters.

The built-in CRM is a shared workspace. External CRM account sync, individual logins/roles, message delivery, arbitrary pipeline stages, custom fields and background reminder delivery are not implemented.
