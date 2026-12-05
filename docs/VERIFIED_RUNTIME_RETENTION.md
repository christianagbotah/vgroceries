# Verified runtime retention

Run the host-installed, reviewed copy of `scripts/ops/retire-verified-runtime.py` after deployment verification, using the same shared deployment lock. The default mode is audit-only. Only `--apply` permits deletion. A lock conflict returns 75; do not bypass the lock.

The trusted host configuration must provide `VG_RUNTIME_ROOT`, `VG_SHARED_LOCK`, `VG_CAPACITY_CHECK`, `VG_RELEASE_REPO`, `VG_HEALTH_URLS` (JSON array), `VG_READY_URL` (one of those URLs), `VG_REFERENCE_ROOTS` and `VG_SYMLINK_ROOTS` (JSON arrays of existing directories). Include effective service configuration, scheduled-task configuration and runtime symlink roots. Keep this host configuration and GitHub credentials outside the repository. The trusted recovery verifier must be installed alongside the script.

The gate requires matching component markers, the immediately preceding compatible rollback, successful health checks, an independently recovered and byte-matched rollback, exact older archive identity and contents, no unknown local-only content or active references, and post-removal health. It excludes other directory patterns, persistent data and backups. A mismatch is a HOLD, not authority to force removal. Preserve audit output in protected host logs; no customer data or secrets in public CI.

Use a bounded post-deployment call or a serialized host timer, with no VPS builds. A successful script run does not certify authenticated transactions or offsite restore. Review held candidates separately.

Migration sets are compared by exact relative file paths and SHA-256 bytes. An additive descendant is reported separately from a modified or missing historical migration, but both remain a HOLD (exit 75). Identical migration files are still required by the automatic retirement gate. The diagnostic does not certify rollback compatibility or authorize deletion. To retire obsolete runtimes after additive migrations, independently restore the current database into an isolated environment, prove the retained rollback runtime against it, verify the retained artifact and current backup, and obtain review of a separate retention policy. Never drop a live migration to satisfy cleanup.

A deployment may legitimately skip a release number. Under the current automatic retirement policy, a non-adjacent retained rollback is still a HOLD (75), with an explicit reason rather than an assertion traceback. Do not change the release markers, delete a retained runtime or treat additive migration history as rollback proof. This diagnostic does not relax any retirement condition. The host-installed copy must be separately verified and reviewed before adoption.

## Owner two-release policy
Authorized bounded apply mode after verified deployment, with marker-change trigger and serialized periodic retries. Retain active and one verified compatible rollback. Retry-named snapshots and old stage directories require exact GitHub archive identity and byte comparison; old stages may contain only verified assets/runtime and an exact trusted schema-engine copy (VG_SCHEMA_ENGINE). Preserve any HOLD, independently deployed legacy service, protected data or dirty worktree.

The active marker is checked against GitHub release identity, and nested project symlinks are inventoried under the deployment lock. A held earlier candidate does not prevent later safe candidates from being processed; at most nine actual retirements per run.

Reviewed generated-cache maintenance accepts an exact remote tip or a GitHub-proven ancestor of main, ignores absent reviewed roots, records hardlinked files and refuses nested mounts. A separately reviewed manifest may opt a linked worktree into normal Git removal only after it is clean, old, recoverable, unreferenced and has no remaining ignored files. Never force-remove or prune unresolved Git metadata.

## Draft release access preflight (2026-12-05)

The repository stores certified runtime archives as draft GitHub releases. A read-only collaborator can read public source but cannot retrieve private draft assets. A 404 or empty release list in that context is not evidence that a release was deleted. The RC57 active and RC56 rollback marker source/archive identities were independently matched against the owner-visible draft release records. This is metadata evidence, not a fresh byte-comparison or full recovery rehearsal.

Use a dedicated project-scoped, authorized GitHub credential in a protected service-specific configuration. Verify the exact active and rollback draft release metadata and asset access as the maintenance service identity, then run audit-only with the shared lock before approving bounded apply. Do not change the shared CLI default account, publish a draft as a workaround, embed a token in a command/log, or weaken archive/compatibility checks. If the credential is unavailable, retain all runtimes and report a hold. The existing offsite database/media recovery gate remains independent.

### Draft-aware release recovery transport

The candidate retention implementation enumerates bounded authenticated release-list pages, requires one exact tag-name match and source SHA, then validates the complete five-asset inventory, uploaded state, size, digest and distinct numeric asset identities. Fetches use those exact repository asset IDs with the binary media type; each downloaded byte stream must match its independently obtained metadata before the existing archive and local-runtime byte comparisons run. Inaccessible or ambiguous active/rollback evidence returns a sanitized HOLD (75). The credential still must be authorized for draft visibility and asset reads; this change neither supplies nor copies credentials. Do not install the host copy or enable apply until exact CI and service-identity audit-only recovery pass.
