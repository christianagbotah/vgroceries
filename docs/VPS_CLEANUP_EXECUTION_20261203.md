# Variety Groceries VPS cleanup execution

Execution window: 2026-12-03/04 UTC. Scope was limited to Variety Groceries resources; other projects on the shared VPS were not touched.

## Results
- Initial release-tree audit: **7.44 GiB**. Final release-tree allocation: **1.77 GiB** across **5** roots; reduction approximately **5.67 GiB**.
- **26** inactive legacy release directories retired after source recovery, lock, active-reference, configuration, symlink and protected-data checks.
- Additional dependency-cache and obsolete-snapshot allocations removed outside the release tree: **6.88 GiB**. Combined directory-accounted reduction is approximately **12.55 GiB**. Hard links and concurrent shared-host activity mean this is not the same as the global `df` delta.

## Retired release directories

| Directory | Pre-retirement allocation (MiB) | GitHub source anchor(s) |
|---|---:|---|
| `varietygroceries-api-price-fix-20261122` | 8.7 | `d99d82c2` |
| `varietygroceries-portal-admin-guides-06091d1-20261122` | 91.1 | `06091d15` |
| `varietygroceries-portal-admin-price-20261124` | 94.1 | `23692b33` |
| `varietygroceries-portal-catalog-fix-20261123` | 93.0 | `ffabc28d` |
| `varietygroceries-portal-compact-hero-794bcea-20261122` | 92.2 | `794bceae` |
| `varietygroceries-portal-dates-c35cd88-20261122` | 91.1 | `c35cd885` |
| `varietygroceries-portal-footer-d7eb01e-20261121` | 90.9 | `d7eb01ea` |
| `varietygroceries-portal-footer-row-022d955-20261122` | 90.7 | `022d955a` |
| `varietygroceries-portal-hubtel-safe-107fc4f-20261117` | 92.8 | `107fc4ff` |
| `varietygroceries-portal-hubtel-stage-5491557-20261117` | 92.8 | `5491557e` |
| `varietygroceries-portal-human-dates-691223d-20261122` | 90.7 | `691223d6` |
| `varietygroceries-portal-integrations-20261122` | 91.3 | `b4693f9b` |
| `varietygroceries-portal-otp-e9600d7-20261121` | 90.9 | `e9600d72` |
| `varietygroceries-portal-payment-key-20261121` | 94.8 | `107fc4ff` |
| `varietygroceries-portal-public-manual-20261122` | 94.3 | `8a346a9e` |
| `varietygroceries-portal-track-number-46beb48-20261121` | 228.7 | `46beb48c` |
| `varietygroceries-portal-track-otp-1e91ad2-20261121` | 90.9 | `1e91ad2b` |
| `varietygroceries-portal-track-retry-969924f-20261122` | 92.7 | `969924f5` |
| `varietygroceries-pos-staging-api-hosted-enabled-20261121` | 258.9 | `5491557e, 99d8c8ad, 8ed15012` |
| `varietygroceries-pos-staging-api-hubtel-5491557-20261117` | 258.8 | `5491557e` |
| `varietygroceries-pos-staging-api-hubtel-fees-8ed1501-20261120` | 258.9 | `5491557e, 99d8c8ad, 8ed15012` |
| `varietygroceries-pos-staging-api-hubtel-readiness-99d8c8a-20261120` | 258.8 | `5491557e, 99d8c8ad` |
| `varietygroceries-pos-staging-api-otp-lockfix-3a55b4f-20261122` | 553.4 | `3a55b4f2` |
| `varietygroceries-pos-staging-api-payment-key-20261121` | 258.9 | `5491557e, 99d8c8ad, 8ed15012` |
| `varietygroceries-pos-staging-api-track-limit-1db444f-20261122` | 553.4 | `1db444f9` |
| `varietygroceries-pos-staging-api-track-number-46beb48-20261121` | 258.9 | `5491557e, 99d8c8ad, 8ed15012` |

Per-root sizes are individual `du -sx` measurements; hard-linked files can make their sum exceed physical blocks freed.

## Remaining release directories

| Directory | Current allocation (MiB) | Retention reason |
|---|---:|---|
| `varietygroceries-api-20261121-hosted-045646` | 552.9 | current production API |
| `varietygroceries-api-80182f7-verified-lots-off-20261115` | 552.0 | previous production API rollback |
| `varietygroceries-portal-fd86811-uat-attendance-20261115` | 89.5 | active legacy portal service |
| `varietygroceries-pos-staging-api-otp-d96fc43-20261121` | 553.4 | previous POS staging API rollback |
| `varietygroceries-pos-staging-web-readiness-20261120` | 64.8 | POS staging web source/build snapshot; dependencies retired |

Canonical public portal RC56 and RC55 remain separately under the application runtime directory. Their GitHub `runtime.tar.gz` digests match the local release markers: RC56 `5e697aa1381d8d025d3397d0804dd50f54bdb4d8cb858e6f7cc33b4353d5ca89`; RC55 `29316f19466061559bf4d24a48139c9a821f7216021cedba84f1b1bb396cf098`.

## Additional cleanup outside the release tree

| Cleanup | Allocation removed |
|---|---:|
| Three development worktrees: API dependency caches | 1.50 GiB |
| Two worktrees: contracts dependency caches | 0.06 GiB |
| Shared worktree dependency cache and symlink | 0.95 GiB |
| Temporary worktree dependency caches | 2.89 GiB |
| Verified L3 source/build snapshot | 1.32 GiB |
| Duplicate RC2 runtime already in GitHub | 0.15 GiB |
| **Total** | **6.88 GiB** |

Inside the release tree, 1,229 verified dependency groups (1,818,849,280 bytes across two passes) were removed from obsolete staging API builds using a downloaded, checksum-verified RC55 recovery archive. A further 1,045,352,448 bytes of POS staging web-readiness dependencies were removed while preserving source, `.next`, lockfiles and its environment symlink. These are included in the release-tree reduction above, not added again to the outside-release total.

The L3 snapshot was removed only after all 793 tracked files matched GitHub commit `f635f3f133cbd99a3cc40a9acd93dac8b2d939de`. Root-level deployment evidence was privately archived; its referenced database backup was checksum-verified and preserved. The local RC2 temp archive was removed only after its SHA-256 matched the GitHub `v1.0.0-rc.2` asset digest `d0ea43cdc04802c91957bca7c0ed3f644c286eb73bae2e6d12774475b1545646`.

## Protected resources and worktrees

- No database directories, database dumps, customer records, uploaded media, environment files, credentials, SSL material or required backups were deleted.
- L4 test, dispatch-rider, POS staging, wave-L2 and adjustment-QA databases/backups were preserved.
- Dirty source worktrees were preserved. Cache-only removals left reviewed Git status unchanged. The dispatch-rider nested worktrees and L4 `working.patch` remain intact.
- Two inactive `.before-track` systemd drop-in backups referencing retired payment-key builds were checksummed and moved to protected host operations storage. `systemctl daemon-reload` completed; effective service paths remained unchanged.

## Post-cleanup verification

- All seven required systemd services active: production API, media worker, legacy portal, canonical portal, POS staging API, POS staging web and POS staging PostgreSQL.
- Public site, public portal, legacy portal, staging portals and staging/demo web endpoint all returned HTTP 200.
- Production and staging API readiness checks both reported database connectivity `up`.
- Nginx configuration test passed. Automatic runtime-retention path/timer and reviewed-cache-retention timer are enabled and active.
- GitHub RC56 and RC55 assets match release markers; historical source commits and overlays remain in GitHub main history or annotated recovery tags.
- Final shared VPS snapshot: 313 GiB total, 225 GiB used, 85 GiB available (73% used).

## Remaining acceptance work

This records storage cleanup and local restore evidence, not full application completion. Authenticated end-to-end business workflows and uploaded-media acceptance remain open. The latest consolidated Variety Groceries backup and L3/L4/POS staging backup archives restored successfully in isolated PostgreSQL 18 tmpfs clusters; this is not an offsite restore. Independent encrypted offsite recovery remains outstanding. Retained L4, dispatch-rider and wave-L2 database clusters and dirty worktrees remain protected pending exact recovery/dependency review.


## 2026-12-04 — isolated database restore rehearsal and protected-data audit

- The SHA-256 manifest for the latest consolidated active Variety Groceries database backup (`backup-20261203T102825Z`) passed. A full restore into a separate PostgreSQL 18 cluster on `/dev/shm` succeeded: 26 MB restored, 294 non-system tables and four non-system schemas.
- Three additional archives were restored into isolated PostgreSQL 18 databases: the L3 baseline backup (20 MB, 212 non-system tables), the L4 pre-build backup (21 MB, 216 non-system tables), and the POS staging backup (13 MB, 79 non-system tables). The L4 backup predates the L4 test database and is not an exact current-cluster recovery proof.
- All temporary restore clusters were stopped and their tmpfs directories removed. The original database clusters, backups and live services were not modified by the restore tests.
- Read-only database inventory: the L4 test and dispatch-rider clusters report no running server and have stale `postmaster.pid` files while their control data says `in production`; treat both as unrecovered and preserve them. The wave-L2 cluster is cleanly shut down but no exact matching backup was found in reviewed project backup locations. The POS staging PostgreSQL cluster is active; its latest backup restored successfully.
- No L3/L4/dispatch/wave/POS database directory or backup was deleted. No stale PID file was removed. Independent encrypted offsite recovery, exact dispatch/wave recovery mapping, authenticated business workflows and uploaded-media acceptance remain open.
