# Reception test for Nelliady and Kilinochchi

This is a disabled staging integration. Smart Campus v37 and the Fees service need no changes to run the local tests. No valid payment, attendance change, email, WhatsApp message or student lookup is possible through this test handler.

## Run locally

From the repository root with Node 24 run

```sh
node pilot/desk/access.test.cjs
node pilot/desk/reception-ui.test.cjs
node pilot/desk/build-reception.cjs
```

The builder writes two pages to the current directory. DMI_Billing_Quick_Actions.html is an offline exercise with simulated sessions. Open the file locally. Reload to clear both in-memory ledgers. The other page, billing-reception-test.html, is the gated staging client. Keep the offline exercise out of any site deployment.

| Branch | Campus branch ID | First student | Course + registration | Opening paid | Test payment | Balance | First sample |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Nelliady | BR-NLI | NLI-TEST-01 | 34,000 + 1,000 | 6,000 | 5,000 | 24,000 | NLI-0001 |
| Kilinochchi | BR-C005 | KIL-TEST-01 | 24,000 + 1,000 | 5,000 | 3,000 | 17,000 | KIL-0001 |

All amounts are examples in Sri Lankan rupees. The warning shows elapsed days from the oldest unpaid instalment. Billing accepts overdue payments. No attendance override is included. Previewing a draft or downloading a PDF cannot send it.

## Billing quick actions

The five links in the reception dashboard appear only for gated pilot reception sessions. The separate offline file uses a branch picker and simulated accounts. All actions use the same branch ledger. No outbound messages are possible.

| View | Acceptance check |
| --- | --- |
| New Bill | Review the combined course and registration total, then confirm a sample payment once. |
| Student Fee Status | Search the sample ID, course or student. Press Enter on an exact ID to show the instalment schedule. |
| Outstanding List | Compare the entire unpaid balance with just the past-due portion. A fully paid account must disappear. |
| Receipt Reprint | Search a receipt number. Check the original amount, timestamp and balance on the PDF or print view. |
| Email & WhatsApp | Select the receipt and check both text previews. Delivery is disabled. |

The first student starts 35 days late. The second starts 34 days late. The third is due on the day the ledger starts. Manager review relates to attendance only. The test does not grant attendance, send messages, synchronize fees or use student contact information.

## Isolated integration checklist

1. Use a separate restricted test origin, separate Apps Script project and synthetic data store. Keep live properties, API keys, session rows, student records, credentials, triggers, collections and delivery services out of the copy. Use the same reception login flow and test identities with the pilot branch assignments. Never paste a production token into a test page.
2. Include ReceptionTest.gs in the test project only. Verify that the test session returns userId, username, role and branchId. The active staff lookup expects UserID, Username, Role, Status and BranchID in CONFIG.SHEETS.RECEPTION_USERS. Confirm these names against the isolated copy before testing. The handler uses the Campus requestExactRow_ helper.
3. Add this entry inside the authenticated `const routes = {` block in the staged Code.gs after normal session validation. Keep the action out of publicActions. The handler rejects GET.

```js
'receptionTestV14': () => receptionTestV14_(method, params, user),
```

4. Use the isolated deployment for the test site's login and API_URL. In the private staging copy only, set origin in js/reception-test-stage.js to that site's exact HTTPS origin and endpoint to the same test Apps Script /exec URL. The checked-in settings are empty. Restrict the site to test operators and exclude unrelated external integrations. No changes to the public site are part of this exercise.
5. Check real browser sign-in and sign-out on the separate test service. Each pilot reception role should see five billing actions, three fictional accounts and only the receipts for that branch. Repeat the two rows above in fresh ledgers. Verify inactive and expired sessions fail, branch changes are rejected, repeated clicks produce one receipt, and PDF reprints leave the total unchanged. Check whether a separate staging login integration for existing staff accounts has been approved before using those accounts. Never test with real transactions.
6. Disable the staging deployment after testing. Isolated properties use the prefix DMI_RECEIPT_PRACTICE_V14. with a limit of 60 receipts per branch. Archive or retire only the isolated test project.

Automated tests use mock user records, a simulated DOM, a simulated Apps Script lock and properties. They do not verify an actual staff login, live fee parity, printer output, message delivery or real concurrent requests. A separate review is needed before any live deployment.

## Local session check

Run `node pilot/desk/session-replay.cjs` with two anonymized fixtures on standard input. Add `--serve` for a temporary loopback browser rehearsal. It creates a fresh practice ledger in process memory and stops accepting requests after 15 minutes. The printed URLs select sample roles. They grant no Campus access. Keep this test utility off any web deployment.

Match the account ID, login name, reception role and branch between a successful sign-in record and its active staff record before substituting local aliases. Exclude secrets, contacts, names and student data. Do not save any original session row. Each entry in the two-element JSON array has these fields.

- `staff` contains UserID, Username, BranchID, Role and Status.
- `session` contains the same four identity fields, CreatedAt and ExpiresAt. Use ISO timestamps with the correct timezone. Both time intervals must include the test time.
- Use test-staff-0 and desk-0 for the first ID and username and test-staff-1 and desk-1 for the second pair. Include one BR-NLI and one BR-C005 reception record. The script rejects unknown fields.

The checks cover admission to the test handler, expiry, cross-branch denials, fee arithmetic, repeat requests, stale balances, PDF and message contents. This verifies downstream branch handling using login metadata. It cannot prove password validation, live session termination, or the path from a live dashboard to the pilot.
