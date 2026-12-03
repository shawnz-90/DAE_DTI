# GAMMA DTI+

Next.js + TypeScript + Ant Design application skeleton, with SQLite and Docker deployment.

## Local development

Requires Node.js 22 LTS and npm.

On Windows, double-click `start-dev.cmd` in the project root. It switches to the project directory and runs `npm run dev`, without port checks or automatic dependency installation. Keep its terminal open; use Ctrl+C to stop.

```sh
npm ci
npm run dev
```

Open http://localhost:3000. SQLite is created lazily at `data/app.sqlite` when the database is first accessed. Set `SQLITE_PATH` to override the location; `.env.example` documents the default.

Use local development for day-to-day work: saving source files automatically updates the application without rebuilding a Docker image. If the Docker service is running, stop it first with `docker compose stop` to free port 3000. Local SQLite data lives in `data/app.sqlite`; the Docker database remains separately stored in its named volume.

## Routes

| Path | Purpose |
| --- | --- |
| `/` | Home |
| `/orders` | Read-only source order list |
| `/orders/[id]` | Read-only order detail and Create DAE action |
| `/daes` | DAE draft list |
| `/daes/[id]` | Editable DAE copy and JSON export |
| `/documents`, `/documents/[id]` | Legacy redirects to source orders |
| `/mappings` | Mapping configuration |
| `/mappings/[id]` | Mapping editor |
| `/exports` | Export history |
| `/settings` | Settings |
| `/settings/apis` | Sender API connection, Cookie and response mapping settings |
| `/api/health` | Application and SQLite health check |

## Test data and mapping

The sample `fixtures/DAE-A26000161.json` initializes a local SQLite test source (one document header and 13 article rows). Original strings, numbers and explicit null values are preserved. This fixture is sample data, not an official customs schema or a certification of acceptance by GAMMA2.

Source fields use readable names such as `ORDER_NUMBER`, `LANGUAGE`, `SENDER_NAME` and `QUANTITY`. Existing legacy field names and saved mappings migrate automatically in one transaction, preserving stored values and custom selections. The document view groups information into labeled cards; the mapping view shows business labels and source names, with full JSON paths available on demand.

- `/orders`: read-only original orders. Create DAE copies the selected order header and all article rows into independent draft tables in one transaction. Multiple copies are supported.
- `/daes`: list editable copies with their source-order links.
- `/daes/[id]`: edit the selected copy only. Changes autosave after a short pause; both header actions wait for saving before opening mappings or downloading JSON. Fields originally null accept JSON values; number fields retain their numeric type and numeric strings retain their exact text. Concurrent edits and stale exports are rejected using the draft revision.
- `/mappings`: edit the 74 shared field mappings and preview the source sample. `/mappings?dae=[id]` previews and exports the selected draft. Article mappings apply to every row. No export is allowed without selecting a DAE.
- `/exports`: view generation history. Each export stores its JSON snapshot and mapping version.

Export uses the saved mapping; save changes before downloading. SQLite stores the profile between restarts. Initial seeding never overwrites existing data. Local test mode has no authentication or live ERP connection. The sample's single certificate, transport unit and package per article are retained; extending those repeating groups requires expanding the source model.

Source orders live in `source_orders` / `source_order_articles`. Editable copies live in `dae_drafts` / `dae_articles`; editing and exporting never writes to the original order. The one-time migration preserves the previous editable data as a DAE and independently seeds the original order from the provided fixture. Legacy tables are retained, and old export history is linked to the migrated draft.

## Sender reference API

Configure `/settings/apis` before querying the live customs reference. The `api_settings` SQLite table stores the URL template, reference excise number, request timeout, authentication mode, result path and response field mappings. The supplied `entreposage` / `lieuSeed` response is preconfigured, including address composition (`numeroVoie + nomVoie`) and the customs office reference.

Paste the Cookie header value into the masked Cookie field, save, and test the connection. Leave it empty to retain the saved value; use Remove Cookie and save to clear it. Cookies are encrypted using AES-256-GCM and a local key at `data/.api-secrets.key` (next to the configured SQLite file). Back up that key with the database. It persists in the same Docker data volume. Cookie values are never returned by configuration endpoints. An optional server environment variable can supply a fallback credential. Expired sessions require a replacement Cookie.

`ConsignorTrader` (Expéditeur) is copied from the original order and remains editable in the DAE. The API never overwrites its fields. `PlaceOfDispatchTrader` (Lieu d’expédition) is read-only and populated exclusively through API selection. Its separate “N° d’accise de recherche” input starts with the current DAE consignor’s `TraderExciseNumber` (`SENDER_EXCISE_NUMBER`) and may be changed independently without modifying the consignor. Opening the page and typing never trigger a lookup: only Search or Enter submits a request. Requests are uncached. One result is applied automatically; multiple results require a choice. The warehouse number comes from the selected result's `numero`, never from the search input.

The browser calls the local `/api/referentiels/expediteurs` proxy, which keeps the Cookie server-side and forwards to the configured customs URL. Error responses include the real upstream HTTP status, its safe message and the external URL. Upstream 4xx/5xx statuses are preserved; connection failures use 502 and timeouts use 504. HTML/login redirects are identified separately. Error bodies are size-limited, rendered as plain text and stripped of configured credentials. The DAE lookup and API connection test both display these details.

Search results are retained server-side in `sender_lookup_results` for 15 minutes. `/api/daes/[id]/dispatch` accepts lookup and candidate IDs, reads API values server-side and saves the dispatch place and customs office with the draft revision. It never trusts client-submitted location values or changes the consignor. General DAE updates reject modifications to `DISPATCH_` fields. Existing API settings migrate from sender-field targets to dispatch-field targets without losing the encrypted Cookie. A one-time migration restores existing consignors from their original orders and retains a backup of changed drafts in `dae_revision_backups`; later manual consignor edits are preserved. Original orders are never changed. Authentication failures, timeouts and expired search results preserve saved data.

```sh
node scripts/test-mapping.cjs
# With the local dev server running; saves a profile version:
node scripts/test-integration.cjs
node scripts/test-order-edit.cjs
node scripts/test-expediteur-api.cjs
```

The mapping test compares reconstructed JSON to the supplied sample. The integration test checks pages and mapping persistence. The DAE editing test creates temporary copies, verifies read-only orders, independent drafts, isolated edits, version conflicts, DAE-specific exports, exact fixture round-trip and preservation of migrated data; it removes only the copies and exports created by that test. Tests expect the default saved mapping and local `data/app.sqlite` database.

## Docker (production deployment)

```sh
docker compose up -d --build
docker compose ps
docker compose logs -f app
```

Open http://localhost:3000. The service binds to localhost only. SQLite persists in the `app-data` named volume across container replacements. `docker compose down` preserves data; adding `-v` deletes the volume and database.

Keep a single application replica when using this local SQLite volume. Configure authentication and HTTPS before exposing the application beyond the local machine.

## Checks

```sh
npm run lint
npm run typecheck
npm run build
```
