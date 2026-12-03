# Week 9 verification record

Your name: Chamoo Lakshitha | 20094106
Date: 2026-11-26
Atrium copy used for the before result: Atrium v0.1.0 (local repo copy)
Atrium copy used for the after result: Atrium v0.1.0 (local repo copy, after Week 8 remediation)

Fill this in as you work. Keep passwords and session cookies out of the record. If a check cannot be run, name the missing evidence instead of writing that it passed.

## 1. The claim I am checking

The search text someone types into the directory (`/directory?q=...`) should only ever be treated as data, never as part of the SQL command itself. In plain terms: if someone enters `' OR '1'='1`, it shouldn't dump every user in the database — it should just be searched as a literal piece of text that matches nothing.

## 2. Original evidence and change

- Account and starting data: Signed in as Alice Nolan. The seed data has three users: Alice Nolan (id 17), Bob Keane (id 18), Morgan Doyle (id 99).
- Page or request: `GET /directory?q=...`
- Exact original search text: `' OR '1'='1`
- Expected result for an ordinary search: Only users whose name or department actually contain the search text.
- Original status and result-table rows: Before the Week 8 fix, this returned `200 OK` with all 3 users — the classic SQL injection bypass.
- Source file and lines changed in Week 8: `src/handlers/directory.js`, the `searchDirectory()` function (around lines 8–12).
- How the change is meant to enforce the claim: Instead of gluing the search text straight into the SQL string, it now uses `?` placeholders with `LIKE '%' || ? || '%'`. The database gets the query structure and the user's text as two separate things, so the text can never change what the query actually does.

## 3. Original check repeated

- Same search text and account used?: Yes — same `q=' OR '1'='1` payload, signed in as Alice.
- Address or request: `GET /directory?q='%20OR%20'1'='1`
- Expected result after repair: `200 OK` with 0 rows — the payload is treated as a plain text string that doesn't match anyone.
- Actual status and result-table rows: `200 OK`, 0 rows.
- What changed from the original observation: Before the fix, all users came back. After the fix, nobody comes back because the injection payload is now just treated as literal text to search for.

## 4. Targeted verification

Automated test file or repeatable manual procedure: `tests/functional/directory.test.js` — I'd add a test that sends `' OR '1'='1` as the `q` parameter and checks that none of the three seed users show up in the results table.

| Search text or empty search | Expected result-table rows or empty state | Actual result | Pass or fail |
| --------------------------- | ----------------------------------------- | ------------- | ------------ |
| `' OR '1'='1`               | 0 rows                                    | 0 rows        | Pass         |
| `Alice`                     | Alice Nolan                               | Alice Nolan   | Pass         |
| `Finance` (department)      | Bob Keane                                 | Bob Keane     | Pass         |
| `ZZZ_NOMATCH`               | 0 rows / empty state                      | 0 rows        | Pass         |
| (empty search)              | All 3 users                               | All 3 users   | Pass         |

Could this check fail on the original handler? Yes, absolutely. Before the fix, the search text was just stuck straight into the SQL string with `'%' + q + '%'`, so `' OR '1'='1` became part of the actual command and returned everyone. After the fix it's bound as a single literal value, so it matches nothing.

## 5. Rescan

- Tool and command or scan settings: `npm run scan` — runs semgrep with the rules in `scan-rules/sql.yaml`.
- Was the directory reached as a signed-in user, if using ZAP?: N/A — I only ran the static scan, didn't use ZAP.
- Rule or alert, file or page, and result: The `sql-built-by-joining-text` rule flags `src/db/reset.js:12`, but that's a static INSERT statement, not user input.
- Before and after difference: Before Week 8, `src/handlers/directory.js` was flagged for stitching user input into SQL. After the fix, `directory.js` is clean. The only leftover finding is `reset.js`, which uses `?` placeholders and isn't a real injection risk since the SQL text is hardcoded application code, not something a user controls.
- What this tool result can and cannot establish: It confirms the directory search no longer builds SQL by sticking user-supplied text into the query string. What it can't do is tell the difference between harmless static SQL and dangerous concatenation, so the `reset.js` flag is a false positive for our purposes.

## 6. Ordinary behaviour and related path

- Empty search result: Returns all 3 users — that's the original intended behaviour when `q` is empty.
- Name search result: Returns matching users (e.g., `q=Keane` gives just Bob Keane).
- Department search result: Returns matching users (e.g., `q=Finance` gives just Bob Keane).
- No-match result: Shows an empty state with a "no results" message.
- `npm test` result, including failing test names if any: All 22 tests pass, 0 failures.
- Related input or route chosen and why: `GET /directory?q=...` — this is the route that had the SQL injection in Week 6 and got fixed in Week 8.
- Expected and actual result for that variation: `q=' OR '1'='1` was expected to return 0 rows after the repair, and it did return 0 rows.
- Code path it reached: `showDirectory()` → `searchDirectory(db, q)` → `db.prepare(sql).all(q, q)`.

## 7. Final judgement

Choose one: **Repaired for the checked property**.

Explain your answer using the original comparison, targeted check, rescan and ordinary search results. State how far the answer reaches.

The Week 8 fix swapped out string concatenation for parameterized queries in `searchDirectory()`. The original injection payload (`' OR '1'='1`) now returns 0 rows instead of every user, which shows the input is being handled as data, not as part of the SQL command. Normal searches (by name, department, or empty) all still work as before. All 22 tests pass and the static scan no longer flags `directory.js`.

This covers the directory search route (`GET /directory`) and the `searchDirectory()` function specifically. It doesn't say anything about other routes that might have similar problems.

## 8. Residual risk and limits

- One issue outside this repair: Other places in the app (like admin user management, profile endpoints, or API routes) could have similar injection issues — they weren't part of this fix and still need checking.
- One check not run or uncertainty remaining: I didn't run a live dynamic scan (like OWASP ZAP) against the running app to double-check there's no SQLi over HTTP.
- What another engineer should check next: Look at the remaining routes (`/admin/users`, `/api/*`, `/profile`) for the same kind of string-concatenation SQL pattern, and add the SQLi payload test to `tests/functional/directory.test.js` if it isn't there already.
