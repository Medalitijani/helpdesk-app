# Security hardening and deployment boundary

This repository is a portfolio demonstration. Do not use it to store real customer or employee tickets until the controls below have been implemented and independently tested.

## Controls present in the current application

- Password hashing with bcrypt.
- Session ID regeneration after login and registration.
- HTTP security headers through Helmet.
- Authentication rate limiting.
- Role checks refreshed from the database.
- Parameterized SQLite queries and input validation on ticket operations.
- HttpOnly session cookies with SameSite=Lax and Secure in production.

## Remaining production gates

### 1. CSRF and request-origin validation

SameSite=Lax is a useful browser mitigation, not a complete CSRF design. Before accepting real user data, implement a synchronizer token or a strict same-origin policy for every state-changing route. Cover login, registration, logout, bootstrap, ticket creation, comments, role changes, and ticket updates. Add tests proving cross-origin requests are rejected and legitimate same-origin requests still work.

### 2. Session storage

The default express-session MemoryStore is not suitable for production. Select a maintained persistent session store compatible with the deployment platform, configure expiration and cleanup, and verify that sessions survive a process restart as intended. Do not run multiple instances with independent in-memory sessions.

### 3. Deployment and secrets

- Set a long, random SESSION_SECRET outside source control.
- Remove ADMIN_BOOTSTRAP_TOKEN after the one-time administrator bootstrap.
- Keep Resend credentials in server-side environment variables.
- Use HTTPS and verify proxy trust settings against the actual hosting topology.
- Confirm SQLite persistence and backup behavior on the hosting platform before relying on stored tickets.

### 4. Data and operational controls

- Define who can access ticket descriptions and comments.
- Establish backup, restore, retention, and deletion procedures.
- Avoid sending sensitive ticket contents to email notifications.
- Add structured audit events for privileged actions.
- Add platform-level monitoring and alerting for repeated authentication failures.

## Release verification record

For each future security change, record the commit, test command, test result, and deployment verification. A documented recommendation is not evidence that the control has been implemented. The application remains a demo until the production gates above are closed.
