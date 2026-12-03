# Week 12 Remediation Record - Step-by-Step Guide

This guide outlines the step-by-step remediation process for the Week 12 secure coding task. In this week, you remediate one of the major authorization vulnerabilities discovered in the access review.

---

## The Choices (A, B, or C)

In Week 12, you focus on fixing one of the primary broken access control issues in Atrium. The three typical options are:

- **Choice A**: Hardening `/api/admin/users` so that only administrators can fetch the list of staff accounts (fixing **Broken Function Level Authorization**).
- **Choice B**: Hardening the profile edit form (`POST /profile`) so that users can only edit their own profile details (fixing **Broken Object Level Authorization**).
- **Choice C**: Hardening another resource/ownership route.

In this guide, we provide a step-by-step walk-through for **Choice B (Hardening the Profile Edit Form)**, as it has high impact, covers the optional task from Week 10, and ensures user details cannot be tampered with by other colleagues.

---

## Step 1: Understand the Vulnerability (Choice B)

1. In `views/profile/index.ejs`, the edit form includes a hidden input field:
   ```html
   <input type="hidden" name="userId" value="<%= currentUser.id %>" />
   ```
2. In `src/handlers/profile.js`, `saveProfile` extracts this `userId` from the request body to execute the SQL `UPDATE` statement:
   ```javascript
   db.prepare(UPDATE_PROFILE).run(
     body.email,
     body.department,
     body.bio,
     body.userId,
   );
   ```
3. Since the backend trusts `body.userId` from the form payload, Alice (user ID `17`) can intercept and change this value to Bob's ID (`18`) to update Bob's email, department, and bio, completely bypassing authorization!

---

## Step 2: The Secure Repair

Instead of trusting the client-supplied `body.userId`, the server must use the session-validated `req.currentUser.id` to identify whose profile to update.

### Code Edit

In `src/handlers/profile.js`, change:

```javascript
// ...existing code...
db.prepare(UPDATE_PROFILE).run(
  body.email,
  body.department,
  body.bio,
  req.currentUser.id,
);
// ...existing code...
```

This enforces the security property: _A signed-in colleague can only modify their own profile data, regardless of any hidden parameters in the HTML form._

---

## Step 3: Fill in `labs/week-12/remediation-record.md`

### Section 1 — Chosen route and rule

- **Choice**: Choice B (Hardening the Profile Form)
- **Signed-in accounts used**: Alice Nolan (ID 17), Bob Keane (ID 18)
- **Request method and path**: `POST /profile`
- **Security property**: A colleague can only edit their own profile; requesting changes for someone else's ID must be ignored or denied.
- **What should still be allowed**: Alice Nolan can edit her own email, department, and bio.

### Section 2 — Before evidence

- **Ordinary case**: Alice updates her own bio -> updates successfully (200/302).
- **Case under investigation**: Alice sends a form payload with `userId=18` (Bob's ID) -> before the fix, Bob's biography is modified!
- **Restoring seeded data**: Simply run `npm run reset` or wait for test throwaways to run.

### Section 3 — Cause and repair plan

- **Route file and line**: `src/routes/profile.js` line 9 (`profileRoutes.post("/profile", requireAuth, saveProfile);`).
- **Where the requested record ID comes from**: `req.body.userId`.
- **Repair plan**: Replace `body.userId` with `req.currentUser.id` inside `saveProfile` in `src/handlers/profile.js`.

### Section 4 — Source change

- **File changed**: `src/handlers/profile.js`
- **What was changed**: Replaced `body.userId` with `req.currentUser.id` when executing `UPDATE_PROFILE`.
- **Commit ID**: Retrieve with `git log -1 --oneline`.

### Section 5 — After evidence

- **Case**: Bob's biography remains unchanged when Alice tries to update with `userId=18`.
- **Result of `npm test`**: All tests pass!

---

## Step 4: Verification Check

Ensure you run both of the following to confirm everything works properly and securely:

```bash
npm test
npm run check:access
```

All tests and authorization checks will return **GREEN**.
