# Helpdesk App

## Security updates

State-changing API requests require a synchronizer CSRF token sent in the X-CSRF-Token header. The token is issued by GET /api/auth/csrf, stored in the server-side session, and refreshed after login or registration because those actions regenerate the session. The API also rejects a supplied Origin that does not match the request origin.

Express sessions are stored in the SQLite sessions table by the custom SQLiteSessionStore. This removes the default in-memory MemoryStore and allows sessions to survive an application-process restart **when the SQLite database file itself is on durable storage**.

## Deployment boundary

The connected Render service is currently on the Free plan. Its local filesystem is ephemeral, so the SQLite database and sessions must not be treated as durable across service restarts, redeploys, or host changes. Do not use this deployment for real tickets or personal data. For durable use, attach a supported persistent disk and set DB_FILE to a path on that disk, or migrate the application data and session store to a managed database. Keep this service single-instance while using SQLite.

Set SESSION_SECRET to a long random value in the host environment. Keep ADMIN_BOOTSTRAP_TOKEN private and remove it after the first administrator is provisioned. Set DB_FILE only when you have a verified writable durable path; otherwise the app uses helpdesk.db in the project root.

## Verification

The automated tests cover authentication, administrator bootstrap, ticket authorization, CSRF token enforcement, rejection of cross-origin mutations, and storage of session records in SQLite. Run npm ci, npm test, and npm run lint before deployment. A passing test suite does not verify the durability of the hosting platform's filesystem.

## Demo scope

This is a portfolio demonstration. Do not enter real personal or support data into the current Free-plan deployment. Review SECURITY-HARDENING.md before any production use.
