# iCommercePlux web portal

Independent product frontend, separate from the merchant storefront and tenant operational database. Static, dependency-free source; no merchant database credentials, simulated subscriptions or shared customer sessions. The workspace locator constructs the proposed namespaced merchant sign-in URL from the assigned slug, then requires a separate user click. It does not verify provisioning. Actual hosted registration, package selection and workspace activation need the central authenticated service.

Serve this directory (only the six runtime assets) from its own dedicated virtual host, proposed `icommerceplux.lightworldtech.com`, after domain ownership, TLS and central registry review. No existing Variety Groceries domain needs to change. Build separately through the GitHub hosted iCommercePlux workflow. Do not serve test files or deployment secrets. The test command is `node --test apps/icommerceplux-web/workspace.test.mjs`.
