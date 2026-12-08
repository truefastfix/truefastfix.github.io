# Skyfall website

Read docs/ASSISTANT_OPERATIONS.md before changing deployment or data behavior.
Preserve the existing website branding and the independent skyfall-honeypot Worker.
No private company projects, customer records, credentials or invented portfolio claims in source.
No email required during chat/design. Only explicit contact submission can send an inquiry.
Run npm run check and npm test. Generated staging assets: npm run build:preview.
External services are mocked only in runtime tests. Never treat mock results as live verification.
## Scope-based production verification

For graphics-only, styling, animation, artwork, layout and documentation changes that do not alter AI, contact, API, security or data behavior, require relevant automated regression and responsive/browser tests, a reviewed diff, explicit deployment authorization, a rollback reference, and public publication verification. Live AI requests and actual project/support test emails are not mandatory release gates for these changes. Record unperformed live-service or physical-device checks accurately; do not claim they passed.

For changes affecting AI behavior or integration, verify the affected live model workflow. For changes affecting contact or email delivery, verify the affected full email paths and actual inbox delivery. For changes affecting shared backend, security, authentication or data behavior, verify all impacted workflows. Obtain separate authorization before billable requests or external test submissions. Preserve the rollback branch and actual verification evidence.

These scope-based release gates supersede blanket live-service verification requirements in older release documentation; all other applicable safeguards remain in force.
Use additive database migrations; rollback must preserve submitted inquiries.
