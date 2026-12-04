# VPS storage and release retention policy

## Mandatory scope
The VPS is a runtime host. Build, test, package and publish recovery artifacts using GitHub-hosted CI. Never place secrets, environment files, customer data, operational evidence or database backups in this public repository or its releases.

For each independently required service/environment, retain the active verified runtime and immediately previous compatible known-good rollback. Protect all effective service and restart dependencies, data stores, original media, credentials, backup and restore evidence, and unique development work. Do not infer inactivity from age or filenames.

## Verified retirement
Use the existing host-installed retention service and shared deployment lock; see [VERIFIED_RUNTIME_RETENTION.md](VERIFIED_RUNTIME_RETENTION.md). Audit by default, apply only to explicitly eligible candidates. Recheck effective service configuration, process cwd/exe/maps/open files, symlink targets, scheduled jobs, mount points, rollback compatibility, health and capacity. Verify the exact source identity and durable recovery archive independently, download and checksum it, and compare bytes and required contents. Expiring CI artifacts alone do not suffice. Preserve and record any unresolved HOLD, then process remaining safe candidates. Never bypass a busy lock or add conflicting server-wide cleanup jobs.

The canonical GitHub-built runtime is subject to marker-change and scheduled retention; legacy deployments predating the release pipeline are not automatically eligible. Before retiring a legacy copy, recover and verify its exact historical build or securely preserve it in an approved durable location, reconcile overridden service configuration, preserve any unique content and verify independent restart and rollback paths. A matching Git commit alone is not evidence of an identical runtime artifact. Do not upload unreviewed legacy binaries to a public repository. Generated dependency or cache removal must be independently proven safe and recoverable; do not treat a dependency directory named `.cache` as disposable without inspecting its contents and links.

## Verification and reporting
Record initial and final project allocation, actual shared-filesystem free-space change, each removed path and size, preserved dependencies and hold reasons, exact release and recovery evidence, service readiness, database connectivity, and outstanding acceptance checks. Keep detailed host inventory in protected local audit logs; public documentation must remain sanitized. Do not treat service activity or a health endpoint as proof of a completed authenticated business transaction or backup restore.

## Legacy release source recovery index
The per-directory provenance, GitHub source commits/tags, active/previous runtime exceptions and retirement gates are maintained in [LEGACY_RELEASE_RECOVERY_INDEX.md](LEGACY_RELEASE_RECOVERY_INDEX.md). A source commit/tag is a rebuild anchor, not proof of a byte-identical archived binary. Keep active/previous runtime copies until the corresponding GitHub-built artifact and rollback path are verified.

## Verified cleanup execution
The 2026-12-03/04 Variety Groceries cleanup results, retired roots, retained versions and verification evidence are recorded in [VPS_CLEANUP_EXECUTION_20261203.md](VPS_CLEANUP_EXECUTION_20261203.md). Database clusters, backup sets, environment files and dirty source worktrees remain outside automatic release retirement.
