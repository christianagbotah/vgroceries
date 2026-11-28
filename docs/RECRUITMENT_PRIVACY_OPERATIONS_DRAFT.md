# Recruitment privacy and data custody — proposed operating controls

**Draft for owner approval.** This document is a design and operating checklist, not a published privacy policy or a claim of legal compliance. Public intake remains disabled until authorized. Direct staff hiring is separate.

## Before public intake
- Designate a recruitment data owner and a restricted administrator group; review access and remove leavers promptly.
- Confirm which fields are necessary for evaluation. Public text forms must not solicit national ID, bank details, passwords, medical records or identity document uploads. Publish accurate purpose, contact and applicant request instructions.
- Approve retention periods for submitted, unsuccessful, withdrawn and converted applications, legal holds, and backup retention separately. No automatic deletion period is assumed or activated by this proposal.
- Provide a verified private channel for access, correction or withdrawal requests. Authenticate the applicant using proportionate checks; never disclose another candidate's information. Log request state and resolution without copying candidate data into operational logs.
- Document how conversion records remain linked to the approved staff role and branch without retaining unnecessary duplicate candidate information. Review privacy impacts before any destructive change.

## Secure documents (not enabled)
- Approve a private, access-controlled storage location and backup/recovery strategy; no public URLs, webroot or repository storage. Require allowlisted types, file-signature and size validation, quarantine, malware scanning, and authorized access with audit.
- Do not accept real documents until storage, scan failure handling, access revocation, deletion, retention, restoration and cross-account isolation have been tested.
- No candidate names, contacts, CVs, identity documents, provider keys or production paths belong in the public repository or CI fixtures.

## Release acceptance
- Verify default-off public listing and submission on the installed release; no fake vacancies or live applicant fixture.
- Verify real administrator authentication, branch authorization, staff invitation issuance, revocation and reissue using authorized synthetic identities on a non-production environment.
- Capture owner approval of the actual privacy notice, retention rules, requests process and storage controls separately. Enable public intake only after approval and an explicit deployment change. Retain the ability to stop intake without blocking existing authorized staff activation.
