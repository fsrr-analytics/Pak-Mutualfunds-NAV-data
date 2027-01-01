# Pak-Mutualfunds-NAV-data

Standalone Node.js API for the MUFAP daily NAV and returns, offer prices and sales loads, and expense ratio reports.

- `GET /api/Pak-Mutualfunds-NAV-data` returns the saved snapshot. It returns HTTP 503 until the feed is enabled and a snapshot is available.
- `POST /api/Pak-Mutualfunds-NAV-data` requires the refresh bearer secret. It attempts each report once per Pakistan calendar day between 1:00 a.m. and 5:00 a.m. If a report fails, its previous publication and date are retained when available.

## Test

With Node.js 24 and pnpm, run `pnpm install --frozen-lockfile` and `pnpm test`. The tests simulate MUFAP and the Upstash REST API.

## Deploy

1. Push the extracted project files, including `.github`, to a dedicated GitHub repository.
2. Import that repository into Vercel with the Other framework preset and repository root as the project root.
3. Create an Upstash Redis database. In Vercel's Production environment, set `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` from the database's REST connection settings. Use the token that can write.
4. Set `FUNDS_REFRESH_SECRET` to a strong random value in Vercel and set `MUFAP_COLLECTION_ENABLED` to `true`. Redeploy to apply the settings.
5. In GitHub Actions repository settings, add the same `FUNDS_REFRESH_SECRET` as a secret. Add `MUFAP_COLLECTION_ENABLED` with value `true` and `FUNDS_API_URL` with the full deployed HTTPS endpoint as repository variables.
6. Check the workflow after its scheduled run at 20:10 UTC (1:10 a.m. Pakistan time the following day), then open the endpoint to verify the result. GitHub may delay scheduled workflow runs. If a run starts outside the collection window, the API rejects the attempt.

Only the server needs Upstash credentials. API consumers use the deployed GET endpoint.

To check MUFAP from the deployed server at any hour, open the workflow in GitHub
Actions and click **Run workflow**. A manual run checks all three reports and
logs their results without accessing Redis or using the scheduled collection attempt.
