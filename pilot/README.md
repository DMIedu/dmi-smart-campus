# Smart Campus pilot • Nelliady and Kilinochchi

Test branch only. Do not publish its scanner. The student scanner now requests pilotMarkStudentQRv14 for both scan paths. There is deliberately no fallback to the current write-first endpoint. The live router has no pilot endpoint yet. Use only synthetic records and a separate test deployment with messaging disabled.

Run node pilot/gate.test.cjs with Node 18 or later. The test uses mock services and makes no network calls.

## Connecting the private Apps Script project

- Call campusGateV14_(deps).scan(token, request) after the read-only class picker. Never call the legacy attendance writer before this check. All student attendance paths must enforce the same policy. Leave teacher attendance separate.
- Supply a script lock and verify the session on every request. Resolve the student and class in the signed-in branch on the server. Reject expired sessions, unassigned classes and ambiguous enrolments. Use BR-NLI and BR-C005. Never accept fee data, dates, branch IDs, roles or approvals from the client.
- Resolve colomboDay with Utilities.formatDate(new Date(), 'Asia/Colombo', 'yyyy-MM-dd'). Return a complete verified fee schedule for the matching enrolment from the private Fees service. Include unique instalment IDs, ISO calendar due dates and remaining amounts in integer currency units. Exclude cancelled rows. A missing or unverified result requires manual review.
- Route a separate authenticated manager action to approveToday. Store a unique grant with its server timestamp, reason, manager, branch and key in a private audit log. Treat remarks as plain text. Validate active branch manager status and revocation on each rescan. No approval writes attendance.
- writeAttendanceOnce must enforce uniqueness across existing attendance, retries and concurrent scans, returning the standard student, attendance and summary fields. Reconcile uncertain saves before retrying.
- Before release test the real session, class picker, fee service, manager screen, cross-branch restrictions, date rollover, first entry and concurrent scans in isolation. No live deployment, credential changes or payments are included.
