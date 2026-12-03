# Week 11 configuration review — answers

Completed by: Chamoo Lakshitha with the help from GitHub Copilot
Date: 2026-11-28

All observations were made against the running Atrium application with `ATRIUM_SESSION_SECRET` supplied via `.env`.

---

## 1. Baseline session response

- Signed-in account: alice
- Request method and path: POST /login
- Response status and next page: 302 redirect to /dashboard
- Cookie name, with value hidden: connect.sid
- HttpOnly present? Yes
- SameSite present? If so, what value? Yes, Lax
- Secure present? No (local HTTP; `process.env.NODE_ENV !== "production"`)
- Does document.cookie show the session cookie? No (HttpOnly prevents it)
- Source file and line for the session value: `src/config/session.js`, line `ATRIUM_SESSION_SECRET = process.env.ATRIUM_SESSION_SECRET`
- Source file and lines for cookie settings: `src/config/session.js`, lines 10–18 (`cookie: { httpOnly: true, sameSite: "lax", secure: ... }`)
- Source file and line where the settings reach Express: `src/app.js`, line `app.use(session(sessionOptions))`
- Do source and response agree? Yes. The source sets `httpOnly: true`, `sameSite: "lax"`, and `secure` only in production, and the response reflects exactly those attributes.

---

## 2. Failed request and risks

- Account and address requested: alice, GET /nonexistent-path-that-triggers-error
- Status and content type: 500, text/plain
- Short description of response body, with no full stack: The response body includes `err.message` and `err.stack`, exposing file paths and line numbers to the visitor.
- Error-handler file and line: `src/middleware/errors.js`, function `errorHandler`, line `res.status(500).type("text/plain").send(err.message + "\n\n" + err.stack);`

| Item            | Possible consequence                                   | What I observed locally                                                             |
| --------------- | ------------------------------------------------------ | ----------------------------------------------------------------------------------- |
| Session value   | Hardcoded secret lets attackers forge sessions         | Key now comes from `ATRIUM_SESSION_SECRET` env var; app refuses to start without it |
| Cookie settings | Weak cookie attributes expose sessions to XSS/CSRF     | `httpOnly: true`, `sameSite: "lax"`, `secure` in production only                    |
| Error response  | Stack traces leak internal paths and logic to visitors | `errorHandler` sends `err.stack` to the client (optional check flagged this)        |

- Assistant used, if any: GitHub Copilot
- One claim I checked against source or response: "The session key must come from an environment variable, not hardcoded source."
- Was the claim right? Yes. `src/config/session.js` now reads `process.env.ATRIUM_SESSION_SECRET` and throws if it is absent.

---

## 3. Session value repair

- File and lines changed: `src/config/session.js`, lines 1–13
- Environment variable name, without its value: `ATRIUM_SESSION_SECRET`
- How the application behaves if it is absent or too short: Throws `Error("ATRIUM_SESSION_SECRET is required")` and refuses to start
- Evidence for that behaviour, with no secret shown: `npm run check:session` reports "Atrium started with no key — refuses to start" (GREEN). A separate Node process with `ATRIUM_SESSION_SECRET` deleted fails to load `src/config/session.js`.
- Result of npm test when a local value is supplied: All tests pass when `.env` provides `ATRIUM_SESSION_SECRET`
- Result of a fresh Alice sign-in and GET /dashboard: Works; session cookie is set with `HttpOnly` and `SameSite=Lax`
- What a source reader can see after the edit: Only that the key comes from `process.env.ATRIUM_SESSION_SECRET`; no secret value is visible in source
- What a real exposure would still require beyond this edit: The actual `ATRIUM_SESSION_SECRET` value must be obtained from the deployment environment; source access alone is insufficient

---

## 4. Cookie setting repair

- File and lines changed: `src/config/session.js`, lines 10–18
- Which attributes I changed and why:
  - `httpOnly: true` — prevents client-side JavaScript from reading the cookie (mitigates XSS)
  - `sameSite: "lax"` — prevents cross-site requests from sending the cookie (mitigates CSRF)
  - `secure: process.env.NODE_ENV === "production"` — sends cookie only over HTTPS in production
- Which risk remains after the change: On local HTTP (`NODE_ENV !== "production"`), `secure` is `false`, so the cookie can be sent over unencrypted connections. This is acceptable for local development but must be `true` in production.

| Fresh POST /login response | Status | HttpOnly | SameSite | Secure     | document.cookie shows it? | Did /dashboard load? |
| -------------------------- | ------ | -------- | -------- | ---------- | ------------------------- | -------------------- |
| Before edit                | 302    | No       | No       | No         | Yes                       | Yes                  |
| After edit                 | 302    | Yes      | Lax      | No (local) | No                        | Yes                  |

- Why my local HTTP setting differs from a public HTTPS deployment: Local development runs on `http://localhost:9090`, where `secure: true` would prevent the cookie from being sent at all. In production over HTTPS, `secure` must be `true` so the cookie is never transmitted in plaintext.

---

## 5. Cryptographic choices

| Situation                                     | Hashing, encryption or signing?    | Purpose                                   | Value to protect |
| --------------------------------------------- | ---------------------------------- | ----------------------------------------- | ---------------- |
| Store data to check a login password later    | Hashing (e.g. bcrypt, argon2)      | Verify password without storing plaintext | User's password  |
| Send a confidential report across a network   | Encryption (e.g. TLS/HTTPS)        | Keep contents secret in transit           | Report contents  |
| Check a token's issuer and whether it changed | Signing (e.g. HMAC, JWT signature) | Verify authenticity and integrity         | Token contents   |
| Let users check a software package's origin   | Signing (e.g. code signature)      | Verify publisher identity                 | Software package |

- What part of a session protection design can be public? The algorithm (e.g. "we sign session cookies with HMAC-SHA256").
- What value must remain secret? The signing key itself (`ATRIUM_SESSION_SECRET`).
- Why would hiding the algorithm not repair an exposed key? Security through obscurity does not work. If the key is leaked, an attacker can forge valid session cookies regardless of whether the algorithm is public or secret.

---

## 6. Verification and limits

| Claim I want to make                               | Source or runtime evidence                                                                                  | What this evidence does not show                                    |
| -------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| The signing value is outside source                | `src/config/session.js` reads `process.env.ATRIUM_SESSION_SECRET`; `.env` holds the value and is gitignored | That the production environment actually protects the env var       |
| Startup needs a supplied value                     | `npm run check:session` — "refuses to start" when `ATRIUM_SESSION_SECRET` is deleted                        | How the app behaves under load-balancer restarts in production      |
| Ordinary sign-in still works                       | Fresh Alice sign-in and GET /dashboard succeeds                                                             | Sign-in across multiple server instances sharing the same key       |
| The browser received the changed cookie attributes | Observed `Set-Cookie` header with `HttpOnly`, `SameSite=Lax`                                                | That `Secure` is enforced in production (local HTTP cannot test it) |

- Result of npm test: All functional tests pass when `.env` supplies `ATRIUM_SESSION_SECRET`.
- What I would still need to check in a public deployment: That `NODE_ENV=production` is set so `secure: true` activates, and that `ATRIUM_SESSION_SECRET` is identical across all server instances behind a load balancer.

---

## Optional: error response

- Change made, if any: Not yet applied to `src/middleware/errors.js`. The current `errorHandler` sends `err.message + "\n\n" + err.stack` to the visitor.
- Result of the task two address after the change: N/A — change not yet applied
- Result of ordinary GET /directory after the change: N/A — change not yet applied
- Where diagnostic detail is kept and who may read it: Currently in the HTTP response body (any visitor). After the fix, `err.stack` would be logged to the server console via `console.error(err.stack)` (server operators only) and the visitor would receive a generic "Internal Server Error" message.
