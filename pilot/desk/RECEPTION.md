# Reception test for Nelliady and Kilinochchi

This is a disabled staging integration. Smart Campus v37 and the Fees service need no changes to run the local tests. No valid payment, attendance change, email, WhatsApp message or student lookup is possible through this test handler.

## Run locally

From the repository root with Node 24 run

```sh
node pilot/desk/access.test.cjs
node pilot/desk/reception-ui.test.cjs
node pilot/desk/build-reception.cjs
```

The builder writes two pages to the current directory. DMI_Reception_Test.html is an offline exercise with simulated sessions. Open the file locally. Reload to clear both in-memory ledgers. The other page, billing-reception-test.html, is the gated staging client. Keep the offline exercise out of any site deployment.

| Branch | Campus branch ID | First student | Course + registration | Opening paid | Test payment | Balance | First sample |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Nelliady | BR-NLI | NLI-TEST-01 | 34,000 + 1,000 | 6,000 | 5,000 | 24,000 | NLI-0001 |
| Kilinochchi | BR-C005 | KIL-TEST-01 | 24,000 + 1,000 | 5,000 | 3,000 | 17,000 | KIL-0001 |

All amounts are examples in Sri Lankan rupees. The warning shows elapsed days from the oldest unpaid instalment. Billing accepts overdue payments. No attendance override is included. Previewing a draft or downloading a PDF cannot send it.

## Isolated integration checklist

1. Use a separate restricted test origin, separate Apps Script project and synthetic data store. Keep live properties, API keys, session rows, student records, credentials, triggers, collections and delivery services out of the copy. Use the same reception login flow and test identities with the pilot branch assignments. Never paste a production token into a test page.
2. Include ReceptionTest.gs in the test project only. Verify that the test session returns userId, username, role and branchId. The active staff lookup expects UserID, Username, Role, Status and BranchID in CONFIG.SHEETS.RECEPTION_USERS. Confirm these names against the isolated copy before testing. The handler uses the Campus requestExactRow_ helper.
3. Add this entry inside the authenticated `const routes = {` block in the staged Code.gs after normal session validation. Keep the action out of publicActions. The handler rejects GET.

```js
'receptionTestV14': () => receptionTestV14_(method, params, user),
```

4. Use the isolated deployment for the test site's login and API_URL. In the private staging copy only, set origin in js/reception-test-stage.js to that site's exact HTTPS origin and endpoint to the same test Apps Script /exec URL. The checked-in settings are empty. Restrict the site to test operators and exclude unrelated external integrations. No changes to the public site are part of this exercise.
5. Check real browser sign-in and sign-out on the separate test service. Each pilot reception role should see Test billing, three fictional accounts and only the receipts for that branch. Repeat the two rows above in fresh ledgers. Verify inactive and expired sessions fail, branch changes are rejected, repeated clicks produce one receipt, and PDF reprints leave the total unchanged. Check whether a separate staging login integration for existing staff accounts has been approved before using those accounts. Never test with real transactions.
6. Disable the staging deployment after testing. Isolated properties use the prefix DMI_RECEIPT_PRACTICE_V14. with a limit of 60 receipts per branch. Archive or retire only the isolated test project.

Automated tests use mock user records, a simulated DOM, a simulated Apps Script lock and properties. They do not verify an actual staff login, live fee parity, printer output, message delivery or real concurrent requests. A separate review is needed before any live deployment.
