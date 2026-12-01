# Independent encrypted offsite recovery

The local recovery service remains authoritative for fresh checksum-verified PostgreSQL dumps. Offsite copies must use a separately controlled encrypted repository; a local folder, the application VPS or a public GitHub repository is not an independent recovery destination.

The optional root-only `scripts/ops/verify_offsite_backup.py` workflow requires an owner-approved SFTP Restic repository, independently provisioned and initialized, a pinned repository config ID, a root-only password file and SSH key/known-host setup with strict host-key verification. It accepts a private JSON config with exactly `source`, `repository` (SFTP host alias and absolute path), `repositoryId` (64 lowercase hex), `passwordFile`, and `independentDestinationApproved: true`. Never put the actual values, password, SSH key, backup bytes or remote operational identifiers in GitHub.

Run with `--config /private/operator/config.json` for local preflight only. Explicit `--execute` enables remote access. The command checks the configured repository identity, a complete fresh dump and checksum, uploads only the selected recovery point, and restores the exact snapshot to a private temporary directory and verifies all three file hashes. Existing matching snapshots are restored rather than uploaded twice. No init, retention removal, prune or production database change occurs. A checksum restore is not a PostgreSQL restore rehearsal; schedule and record an independent full database restore drill as well.

Enable a scheduled run only after the authorized target, credential recovery procedure, remote capacity, host identity and independence have been verified. Keep local backups and previous runtimes until independent recovery is demonstrated and any retention change is explicitly approved. This code alone does not establish offsite coverage.

## Runtime compatibility and scope

The verifier streams SHA-256 with Python 3.9 or later. The current automated offsite helper verifies database recovery points only; separately preserve product-media bytes and reconcile their hashes and sizes against an isolated restored database before claiming full recovery coverage. Do not upload database or media bytes to a public repository. A local recovery rehearsal is not independent offsite recovery.
