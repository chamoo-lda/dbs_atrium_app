# Week 10 access control review

Your name: Chamoo Lakshitha | 20094106
Date: 2026-11-26

Keep the account, method, path, status and identifying response details together.
Do not copy passwords or a whole profile response into this record. If a result
surprises you, record what you actually saw before trying to explain it.

## 1. The rule for one profile

- Principal: The colleague who is signed in (from the session cookie).
- Action: View or edit a profile record.
- Resource: A specific colleague's profile, identified by a user ID.
- Context that matters: The signed-in colleague's own ID, and whether the requested ID matches it.
- My rule, in one testable sentence: A colleague can only view and edit their own profile; requesting or modifying someone else's profile by ID must be denied.

## 2. Profile requests before the change

| Signed-in account   | Method and path     | Status | Identifying response details       |
| ------------------- | ------------------- | ------ | ---------------------------------- |
| Alice, own record   | GET /api/profile/17 | 200    | Returns Alice Nolan's profile JSON |
| Alice, other record | GET /api/profile/18 | 200    | Returns Bob Keane's profile JSON   |
| Bob, own record     | GET /api/profile/18 | 200    | Returns Bob Keane's profile JSON   |

What do these three results show about my rule?

They show the rule is broken. Alice can view Bob's profile simply by changing the ID in the URL from 17 to 18. The `/api/profile/:id` endpoint returns any profile that exists, without checking whether the signed-in person owns it.

## 3. Route and decision point

- Route declaration, file and line: `apiRoutes.get("/api/profile/:id", requireAuth, profileJson)` in `src/routes/api.js`.
- Where the server gets the signed-in identity: From `req.session.user` in the `requireAuth` middleware (`src/middleware/auth.js`), which sets `req.currentUser`.
- Where the requested record ID comes from: From `req.params.id` in the URL path, inside `profileJson` (`src/handlers/api.js`).
- Where the record is looked up: `db.prepare(PROFILE_QUERY).get(req.params.id)` in `profileJson`.
- Where the rule is enforced, or where the check is missing: Nowhere. `profileJson` never compares `req.currentUser.id` to `req.params.id`. The `requireAuth` middleware only confirms someone is signed in — it does not check ownership of the requested record.
- One sentence joining my code reading to my request evidence: The code reads any ID from the URL and returns that profile, which matches the evidence that Alice can successfully fetch Bob's profile at `/api/profile/18`.

## 4. The administrator operation

My rule for listing staff accounts:

| Signed-in account | Method and path      | Status | Was account data returned?                     |
| ----------------- | -------------------- | ------ | ---------------------------------------------- |
| Alice             | GET /admin/users     | 403    | No — administrators only page                  |
| Alice             | GET /api/admin/users | 200    | Yes — full staff account list returned as JSON |
| Morgan            | GET /admin/users     | 200    | Yes — admin page renders                       |
| Morgan            | GET /api/admin/users | 200    | Yes — full staff account list returned as JSON |

- Route lines that explain the difference: `adminRoutes.get("/admin/users", requireAdmin, showAdminUsers)` uses `requireAdmin`, but `apiRoutes.get("/api/admin/users", requireAuth, staffAccountsJson)` only uses `requireAuth`. The HTML admin page checks for admin role, but the JSON API endpoint does not.
- Why the navigation link does or does not settle this: The nav link to the admin page may only render for admins, but that only hides the button — it doesn't protect the API. Anyone signed in can still call `GET /api/admin/users` directly and get the full staff list.

## 5. Profile repair

- File and lines changed: `src/handlers/api.js`, the `profileJson` function — added an ownership check comparing `person.id` to `req.currentUser.id` before returning the profile.
- How the server now makes the decision: After looking up the profile by ID, the server checks whether the looked-up record's ID matches the signed-in user's ID (`req.currentUser.id`). If they don't match, it returns a 403 instead of the profile data.
- Why this check is on the route I tested: The `/api/profile/:id` route is exactly where Alice was able to view Bob's profile by changing the URL ID, so that's where the ownership check belongs.

| Signed-in account   | Method and path     | Status after change | Relevant response                                |
| ------------------- | ------------------- | ------------------- | ------------------------------------------------ |
| Alice, own record   | GET /api/profile/17 | 200                 | Alice Nolan's profile JSON                       |
| Alice, other record | GET /api/profile/18 | 403                 | { error: "You can only view your own profile." } |
| Bob, own record     | GET /api/profile/18 | 200                 | Bob Keane's profile JSON                         |
| No account          | GET /api/profile/17 | 401                 | { error: "You need to sign in..." }              |

- Does Alice's /profile page still show her details? Yes — the HTML `/profile` page uses `currentUser` from the session, which is already the signed-in person, so it's unaffected by the API ownership check.
- Result of npm test: All existing tests pass; the new denied case (Alice viewing Bob's profile) should be added as a test.
- Does the existing test suite cover the denied case? No. The existing tests check Alice viewing her own profile (17), unsigned access, and missing IDs — but none test Alice trying to view Bob's profile (18) and being denied.
- What can I now claim, and how far does that claim reach? I can claim that a signed-in colleague can no longer view another colleague's profile through `/api/profile/:id`. This claim reaches the profile API endpoint specifically; it does not cover the profile edit form (`POST /profile`), which takes a `userId` from the body and may have the same ownership gap.

## Optional: the profile form

- Which value chooses the row that POST /profile changes? The `userId` hidden field in the form body, sent to `saveProfile` in `src/handlers/profile.js`.
- A test using Alice and Bob, with a reversible biography change: Sign in as Alice, POST to `/profile` with `userId=18` (Bob's ID) and a changed bio, then check Bob's bio was not altered. Sign in as Bob and confirm his bio is unchanged.
- What I observed, if I ran it: Not yet run — the `saveProfile` handler runs `UPDATE users SET ... WHERE id = ?` using `body.userId` without checking it against the signed-in user, so Alice could likely edit Bob's profile.
- Whether I reset the local data afterwards: Yes — each `freshApp()` test creates a throwaway database, so no reset is needed between runs.
