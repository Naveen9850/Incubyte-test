# Evently

Evently is a full-stack event ticket booking system for the Incubyte Software Craftsperson Apprentice assessment. Customers can find upcoming events, reserve tickets and cancel before the event starts. Organizers manage listings and inventory through an administrator account.

**[Verification report](docs/TEST_REPORT.md)** · 90 backend tests · 69 frontend tests · production build passed on 13 December 2026

![Evently showing upcoming events, filters, prices and seat counts](screenshots/catalog.jpg)

## How it works

- **Discover** concerts, conferences, sports and theatre by name, venue, category, date or price. Sold-out and started events cannot be booked.
- **Book** a positive whole number of available tickets. Each booking stores the owner, event, quantity, timestamp, status, unit price and total. Only the owner can cancel a confirmed booking before its start, restoring the tickets exactly once.
- **Manage** event codes, names, venues, categories, dates, prices and inventory. Administrators can add seats, edit events and delete listings without booking history.

The React SPA uses HTML5, Tailwind CSS, Vite and a shared HTTP client in `frontend/src/api/`. FastAPI routes in `backend/app/api/` validate requests with Pydantic. Authentication uses bcrypt and signed JWTs. Protected routes load the user's current role from SQLite. SQLAlchemy models and database initialization live in `backend/app/models/` and `backend/app/db/`.

## Local setup

Use Python **3.13** with pip and venv, Node.js **24** and npm **11**. Tested on Windows with Python 3.13.7, Node 24.12.0 and npm 11.6.2. SQLite is included in the tested Python distribution. Start in the repository root. Use a fresh checkout and two terminals. Keep existing environment files if you already have them.

### 1. Install the backend

**Windows PowerShell**

```powershell
py -3.13 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
.\.venv\Scripts\python.exe -m pip check
Copy-Item .env.example backend\.env
.\.venv\Scripts\python.exe -c "import secrets; print(secrets.token_hex(32))"
```

If the Python launcher is unavailable, use `python` after checking its version.

**macOS or Linux**

```sh
python3.13 -m venv .venv
.venv/bin/python -m pip install -r backend/requirements.txt
.venv/bin/python -m pip check
cp .env.example backend/.env
.venv/bin/python -c "import secrets; print(secrets.token_hex(32))"
```

### 2. Configure the API and administrator

Edit `backend/.env` locally using the [template](.env.example). Paste the generated value after `JWT_SECRET_KEY=`. Never commit this file, expose its contents in screenshots or put backend secrets in Vite variables.

| Variable | Purpose |
| --- | --- |
| `JWT_SECRET_KEY` | Required signing secret. Use a separate random value per installation. |
| `JWT_ALGORITHM` | Keep `HS256` for this setup. |
| `JWT_ACCESS_TOKEN_EXPIRE_MINUTES` | Defaults to 30. Sign in again when the token expires. |
| `DATABASE_URL` | Defaults to `sqlite:///./event_ticket_booking.db` relative to the backend working directory. For a separate demo use a new filename such as `sqlite:///./evently_demo.db`. |
| `INITIAL_ADMIN_EMAIL` and `INITIAL_ADMIN_PASSWORD` | Optional one-time bootstrap. Leave both blank for customer-only use. |

For an administrator, set both bootstrap values **before the first start**. Use a valid, unused email and a unique password of 16–64 random ASCII characters. Public registration always creates a customer. Bootstrap skips existing addresses and never promotes or resets them. After verifying admin login, stop the server, clear both bootstrap values and restart. Store the password privately.

The API reads process variables. The commands below load the file explicitly. Existing process variables can override the file, so check the intended database location before starting. Startup can migrate an existing database.

### 3. Start the API

In terminal one, use the command for your platform.

```powershell
# Windows PowerShell
Set-Location backend
..\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --env-file .env
```

```sh
# macOS or Linux
cd backend
../.venv/bin/python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --env-file .env
```

Check [health](http://127.0.0.1:8000/api/health) or open the [interactive API reference](http://127.0.0.1:8000/docs).

### 4. Start the frontend

In terminal two, from the repository root on either platform, run the following. Windows PowerShell users can substitute `npm.cmd` for `npm`.

```sh
cd frontend
npm ci
npm run dev -- --host 127.0.0.1 --port 5173 --strictPort
```

Open [Evently](http://127.0.0.1:5173). The client defaults to `http://localhost:8000`. To use an explicit IPv4 address, set `VITE_API_BASE_URL=http://127.0.0.1:8000` in `frontend/.env.local` and restart Vite. Local CORS allows localhost and 127.0.0.1 on port 5173.

A new database has no events. Sign in with the bootstrap account and use **Admin → Create event** to add a future event. Use a separate browser profile for a customer, register, sign in and book tickets. Open **My bookings** to verify the total or cancel.

## Tests and build

From `backend/`, run one of the following. Pytest includes branch coverage and missing-line reporting by default. Its fixtures create a temporary SQLite database.

```powershell
# Windows
..\.venv\Scripts\python.exe -m pytest -q
```

```sh
# macOS or Linux
../.venv/bin/python -m pytest -q
```

From `frontend/`, choose the regular run or coverage run, then build.

```sh
npm test
npm run test:coverage
npm run build
```

The build writes `frontend/dist/`. The [test report](docs/TEST_REPORT.md) includes measured coverage, test-first examples and live checks.

## API

All paths below start with `/api`. Send JSON bodies and `Authorization: Bearer <access_token>` on protected requests. Login returns the token.

| Method and path | Access | Behavior |
| --- | --- | --- |
| `POST /auth/register` | Public | Register with email and password |
| `POST /auth/login` | Public | Authenticate with email and password |
| `GET /events` | Signed in | List upcoming events in time order |
| `GET /events/search` | Signed in | Combine `name`, `venue`, `category`, `date_from`, `date_to`, `min_price` and `max_price` |
| `POST /events` | Admin | Create an event with a unique code |
| `PUT /events/{id}` | Admin | Update the full event details |
| `DELETE /events/{id}` | Admin | Delete an unbooked event, returning 204 |
| `POST /events/{id}/add-seats` | Admin | Add inventory with `{"seats":50}` |
| `POST /events/{id}/book` | Signed in | Reserve seats with `{"tickets":2}` |
| `GET /bookings/me` | Signed in | Retrieve only the caller's history |
| `POST /bookings/{id}/cancel` | Owner | Cancel once before the start |

Create and update use `code`, `name`, `venue`, `category`, `date_time`, `ticket_price` and `seats_available`. Use an ISO 8601 timestamp with an explicit offset. Prices are in rupees with at most two decimal places.

**Inventory edits.** The admin UI includes `expected_seats_available` on PUT. To reduce 15 seats to 12, include the original count of 15 and the desired count of 12 alongside the other fields. A conflicting change returns 409. Sending equal counts preserves concurrent sales. Older requests without an original count can increase unbooked inventory but may receive 200 with a reduction or inventory change on a booked event ignored. Read the returned count. Use add-seats for increments.

**Deletion.** Confirmed and cancelled bookings both block event deletion with 409. This preserves history and prevents orphaned records.

## Storage and limitations

- SQLite stores users, events and bookings. Unique indexes protect emails and event codes. A database check prevents negative seat counts. Conditional updates and transactions protect seat allocation and cancellation. Unit and total prices are stored as integer paise, so later price edits leave existing receipts intact.
- Back up any existing database before startup. The [SQLite migration](backend/app/db/migration.py) upgrades supported legacy FLOAT/REAL monetary columns independently, repairs missing seat checks and booking references, recreates indexes and verifies foreign keys before commit. Invalid records or unsupported constraints can stop startup. Inspect the error and repair a copy before retrying. Never discard an existing database to resolve a migration error.
- The UI displays local times. Date filters use UTC day boundaries. Historical event details may fall back to the event ID because the catalog returns upcoming events only. Missing event details suppress cancellation controls.
- This is a local assessment application. Booking records a reservation and price. No payment processing or live deployment is included.

## Screenshots

The running React and FastAPI application used a separate demonstration database. The catalog appears above.

| Sign in | Choose tickets |
| --- | --- |
| ![Sign in](screenshots/login.jpg) | ![Quantity and total](screenshots/booking-dialog.jpg) |
| **Confirmation** | **My bookings** |
| ![Confirmation](screenshots/confirmation.jpg) | ![Booking history](screenshots/my-bookings.jpg) |
| **Admin** | **Mobile** |
| ![Manage events](screenshots/admin.jpg) | <img src="screenshots/mobile.jpg" alt="Mobile catalog" width="210"> |

## My AI Usage

**GitHub Copilot.** The saved conversations cover planning tests, backend authentication and event operations, booking and inventory rules, frontend components, and refactoring. Earlier commits also identify Copilot as a co-author.

**OpenAI Codex.** Codex compared the repository with the assessment, wrote and ran regression tests, implemented the event-time and inventory fixes, updated SQLite migrations and refined the React interface. It also verified clean installations, operated the live browser, checked HTTP responses and prepared the documentation and screenshots.

**Review and reflection.** I set the scope for each phase, required existing tests to remain intact, and approved the completed phases before proceeding. The verification work exposed a gap between component tests and actual use. For example, a booking test could pass while the catalog closed the dialog before the customer saw the receipt. A regression test now covers that interaction. The most useful part of the AI-assisted workflow was turning a proposed fix into a reproducible check. The live PUT check also showed why a successful HTTP status alone is insufficient when inventory can change.

The [test report](docs/TEST_REPORT.md) distinguishes executed checks from commit-history evidence. The assessment also requires the original conversation records under `prompts/` or public share links.
