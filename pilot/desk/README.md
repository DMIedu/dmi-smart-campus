# DMI receipt pilot

This is a training desk. It has no live billing credentials, student contacts or branch sender sessions. The Dashboard's Billing practice tile opens billing-pilot.html. It stores samples in IndexedDB on this device. Reset deletes both branches' practice history on this device. The isolated Apps Script version uses a private per-user ledger instead. Its server limits practice to 150 receipts. The footer says offline for the standalone template even in the hosted build. The storage indicator at the top gives the active storage mode.

## Exercise

Select Nelliady, first sample, Cash and 5000. Expect NLI-0001 and 24000 remaining on a blank ledger. Switch to Kilinochchi, first sample and enter 3000. Expect KIL-0001 and 17000 remaining. Receipt history preserves prior balances. Daily totals exclude opening payments. Dates use Sri Lanka time. The practice schedules are illustrations, including a sample English schedule. No late charges or discounts are automatically applied.

Email + PDF creates a local unsent RFC 822 draft at an invalid test address. WhatsApp preview offers a text draft with a contact chooser, copy and download. File sharing needs device support. Verify the sender, recipient and attachment manually. Never send training records to students.

## Reproduce

Use Node 20 or later. From the repository root run:

    node pilot/desk/build.cjs
    node pilot/desk/desk.test.cjs
    node pilot/desk/bridge.test.cjs
    node pilot/gate.test.cjs
    node pilot/manager.test.cjs

For an editor-only Apps Script copy, use engine.js and receipt.js as Apps Script source alongside Pilot.gs, with billing-pilot.html as Desk.html. Restrict access to the owner. The standalone private version may inline that same HTML. Do not add the delivery or workbook adapters to the practice web app.

## Integration boundary

FeesBridge.gs is a separate private test adapter. It is not connected to the training app. Use a new synthetic workbook named with prefix DMI V14 TEST - and the column names from bridge.test.cjs, including V14Receipts. Use TEST- enrolments. Require the advanced Sheets service and V14_ISOLATED_BOOK_ID on a private test host. Use a trusted server session validator, mapping current staff to active, id, role and branch. Never accept these fields from the browser. Validation and spreadsheet operations occur under the same script lock. This design requires one writer project. Never point it at production or a backup. Verify return paths for split allocations and old receipt lookups separately. The mock does not exercise real authorizations or network failure timing.

Delivery.gs contains adapters for a later approved release. They deliberately hold training messages. The customer identity, saved receipt, verified contact and consent must come from trusted sources and the operator must have branch permission. Only the authorized sender should have a mail execution route. A quota result or uncertain delivery must be reviewed separately from payment. No public receipt URLs, direct provider API integration or WhatsApp auto-send are included. PDF fields currently use ASCII only. Validate a Unicode renderer for Tamil names before live release.

Do not merge this branch as a live release. Verify active Apps Script versions, backups, shared key rotation, staff login, manager roles, scanner endpoints, fee schedules and arrears policy, signed-in sender, destination verification and branch devices before enabling any real writes or delivery.