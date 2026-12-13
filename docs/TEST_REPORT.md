# Evently test report

**13 December 2026 · Windows · application revision `b041f71` · dependency manifest `1918f08`**

Both automated suites passed. The browser and HTTP checks below used the running application with a separate, file-backed SQLite database. No production or existing application database was used.

## Automated verification

| Check | Observed result |
| --- | --- |
| Clean Python environment | Python 3.13.7, pinned requirements installed, `pip check` found no broken requirements |
| API tests | 90 passed, 1 warning, 63.81 s |
| API coverage | 88% combined statement and branch coverage. 646 statements, 64 missed, 160 branches, 23 partial branches |
| Clean frontend environment | Node 24.12.0, npm 11.6.2, `npm ci` installed 263 packages from the original lockfile |
| Frontend tests | 69 passed in 6 files, 17.47 s |
| Frontend coverage | 95.50% lines, 93.18% statements, 84.23% branches, 92.36% functions |
| Production build | Vite 8.4.2 passed, 35 modules transformed, HTML, CSS and JavaScript emitted |

**159 tests passed.** The Python suite used a new virtual environment and the repository's temporary test database fixtures. The frontend suite and build used a clean copy of the source, Vite config, HTML, public assets and unchanged package files. The frontend component tests mock API boundaries. They are separate from the live evidence below.

After [installation](../README.md#local-setup), run from `backend/` using the virtual environment's Python, then from `frontend/` respectively.

```sh
python -m pytest -q --tb=short
```

```sh
npm run test:coverage
npm run build
```

Pytest enables branch coverage in `pyproject.toml`. Starlette emitted one deprecation warning about using `httpx` with TestClient and suggested `httpx2`. No dependency was upgraded to suppress it. Vite reported plugin timing information for Tailwind during the build.

## Live verification

The application ran on loopback ports 8000 and 5173. FastAPI bootstrapped a temporary administrator. The demonstration events were created through authenticated HTTP requests. The browser used the real React application and API. The seven [screenshots](../README.md#screenshots) come from this run. Codex operated the browser and sent additional HTTP requests to check server-side rules independently.

| Surface | Procedure and observed result |
| --- | --- |
| Setup | Loaded the example configuration with a generated secret using Uvicorn's env-file loader in a temporary directory. Startup created a new SQLite file. The live server used explicit process variables and a separate demo file. |
| Browser, customer | Registered a new account, signed in, checked that Admin was absent, signed out, then signed back in. The catalog originally showed the empty state. |
| Browser, discovery | Listed four upcoming events. Jazz at Sunset was the sole match for Jazz, Garden, concert, 5–7 February 2027 and ₹740–750. Reset restored the list. City Half Marathon showed Sold out with its action disabled. |
| Browser, booking | Increased quantity to two at ₹749.50. The dialog, confirmation and My bookings all showed ₹1,499.00. Seats fell from 24 to 22. |
| Browser, mobile | Cancelled the confirmed booking. Its status changed to Cancelled, the action disappeared and the refreshed catalog showed 24 seats. |
| Browser, admin | Created Open Stage with six seats at ₹120.25 for 21 May 2027, 17:45 local time. Changed the venue from Main Hall to Studio Hall. Time, price and seats were unchanged. Added five seats, observed eleven and deleted the unbooked event. A subsequent API listing confirmed removal. |
| HTTP, access | Anonymous listing returned 401. Customer creation of events, update, deletion and seat addition returned 403. Cancelling another user's booking returned 403. |
| HTTP, validation | Duplicate event codes on create and update returned 409. Zero, negative and fractional quantities returned 422. Overbooking returned 409. Inventory stayed at 24. Sold-out and past bookings returned 409. Past events were absent from the listing. |
| HTTP, history | Booked two seats at ₹19.99. Changing the price to ₹25 with a stale payload preserved three remaining seats. Adding four brought inventory to seven. Cancelling restored nine and retained ₹39.98. Repeat cancellation and deletion with confirmed or cancelled history returned 409. |
| HTTP, start time | Moved a booked event into the past. Cancellation returned 409 and history retained the confirmed booking. |
| HTTP, explicit changes | An unbooked event increased from 10 to 15 using a legacy PUT. A decrease to 12 without an original count returned 200 but left 15. Supplying the expected 15 changed it to 12. Reusing 15 for a further change returned 409. Deletion returned 204, then 404 on repeat. |
| SQLite, read-only check | Stored booking snapshots included 74,950 paise per ticket and 149,900 paise total for the cancelled browser booking. `PRAGMA foreign_key_check` returned no violations. |

## Test-first evidence

| Regression | Test commit | Implementation | Evidence |
| --- | --- | --- | --- |
| Event starts during checkout | `f348447` | `58a9e25` | Two failures before the fix, 24 catalog and booking tests passed afterward |
| Stale inventory writes | `345aa60` | `cc859f7` | Two API failures and one frontend failure, followed by passing focused runs |
| Deletion and foreign keys | `83ceb46` | `fec0ac0` | Two failures, then three passing targeted tests including unbooked deletion |
| Migration rollback and integrity | `168b231` | `250bdb0` | Five failures, then five passing tests after refreshing the test connection's schema cache |
| Custom uniqueness constraint | `e1951df` | `0107534` | One failure, then twelve passing migration and money tests |
| Dialog accessibility and final seat | `acee544` | `02fdc7f` | Two failures, then 41 passing catalog, admin and booking tests |

Earlier test and feature pairs include `fba172b` and `dcc5073` for concurrent booking. The commit order is evidence of sequencing only. Search and monetary precision combined tests and implementation, and admin characterization tests followed the initial dashboard.

## Scope and limitations

- Desktop and mobile browser emulation used 1366 × 900 and 390 × 844 viewport settings. Physical devices, other operating systems and production hosting were not tested.
- The exact transition at event start uses a controlled clock in Vitest. Live requests checked already-started events. Concurrent operations and migration recovery were exercised in automated tests rather than a live load test.
- The assessment specifies event updates and deletion without prescribing conflict handling. Metadata changes and unbooked deletion work. See the [API notes](../README.md#api) for the legacy inventory caveat and booking-history policy.
