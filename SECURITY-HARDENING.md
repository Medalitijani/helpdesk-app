# Security hardening and deployment boundary

This repository is a portfolio demonstration. Do not use it to store real customer or employee tickets until the hosting and operational requirements below are satisfied.

## Implemented in the application

- Password hashing with bcrypt.
- Session ID regeneration after login and registration.
- HTTP security headers through Helmet.
- Authentication rate limiting.
- Role checks refreshed from the database.
- Parameterized SQLite queries and input validation on ticket operations.
- HttpOnly session cookies with SameSite=Lax and Secure in production.
- Synchronizer-token CSRF protection on state-changing API routes. Tokens are stored in the server-side session and sent in the X-CSRF-Token header.
- Same-origin validation when an Origin header is supplied.
- SQLite-backed Express session storage rather than the default in-memory MemoryStore.
- Audit records for administrator bootstrap and user-role changes, committed atomically with the privilege change.
- Notification emails omit ticket descriptions and comment bodies; recipients are directed to sign in to view ticket details.
- Automated tests for missing CSRF tokens, cross-origin requests, session persistence in SQLite, audit records, and ticket authorization.

## Hosting limitations that remain

The connected Render service is currently on the Free plan. Its local filesystem is ephemeral. Although the app now stores sessions in SQLite rather than process memory, those sessions are only durable to the extent that the underlying SQLite file is durable. On the current Free-plan deployment, do not rely on the database or sessions surviving restarts, redeploys, or host changes.

Before real use, attach a supported persistent disk and set DB_FILE to a verified path on it, or migrate the application data and session storage to a managed database. Keep the SQLite deployment single-instance. A multi-instance deployment needs a shared database and compatible shared session store.

## Required operational controls before real user data

- Set a long, random SESSION_SECRET outside source control.
- Remove ADMIN_BOOTSTRAP_TOKEN after the one-time administrator bootstrap.
- Keep Resend credentials in server-side environment variables.
- Confirm HTTPS and proxy trust settings against the actual hosting topology.
- Establish backup, restore, retention, and deletion procedures.
- Define who can access ticket descriptions and comments.
- Avoid sending sensitive ticket contents in email notifications; current notification templates include ticket details and should be reviewed before production.
- Add structured audit events for privileged actions and monitoring for repeated authentication failures.
- Perform a restore test and verify the persistent database path before relying on stored tickets.

## Release verification

Run npm ci, npm test, and npm run lint. Record the commit and test run. A passing automated suite does not prove that Render storage is durable or that the live deployment is configured safely. The application remains a demo on the current Free-plan host.
