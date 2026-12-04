# Legacy VPS release recovery index

Updated: 2026-12-03. This is a source-provenance index for the Variety Groceries legacy runtime snapshots found under `/home/lightworld/releases`. It is not a claim that historical runtime binaries are byte-for-byte archived on GitHub. The source commits and non-main overlays below are retained in GitHub; retired runtime builds can be regenerated from those sources using the GitHub build pipeline.

## Runtime versions that must remain on the VPS

| Service/environment | Current runtime | Rollback / previous | Decision |
|---|---|---|---|
| Production API + media worker | `varietygroceries-api-20261121-hosted-045646` (release marker `8a67514`; build source `80182f7`) | `varietygroceries-api-80182f7-verified-lots-off-20261115` | Keep both; live API and worker use the current symlink target |
| Legacy portal service (port 3037) | `varietygroceries-portal-fd86811-uat-attendance-20261115` | No separately verified runtime rollback identified | Keep active runtime; source components are represented by merged PRs #91, #92 and #100 |
| Canonical public portal (port 3052) | `/home/lightworld/apps/varietygroceries/storefront`, RC56 | `.rc56-rollback`, RC55 | Keep both; public Nginx vhost routes to port 3052 |
| POS staging API | `/home/lightworld/apps/varietygroceries/api` | `varietygroceries-pos-staging-api-otp-d96fc43-20261121` | Keep current and last configured staging runtime |
| POS staging web | `/home/lightworld/workspaces/vgroceries-pos-integrated-20261110` | `varietygroceries-pos-staging-web-readiness-20261120` source/build snapshot | Keep source and `.next`; removed only its unused `node_modules`; its environment symlink remains intact |

## GitHub source recovery anchors

The following non-main source/overlay commits have been pinned with annotated Git tags and verified on the remote:

| GitHub recovery tag | Commit |
|---|---|
| `vg-recovery-portal-hubtel-stage-20261117` | `5491557e6c308f3ef16dc06aec7f8cbd9915a06b` |
| `vg-recovery-portal-hubtel-safe-20261117` | `107fc4ff74595506e3679094e10c3c8ee9e52b4f` |
| `vg-recovery-pos-checkout-readiness-20261120` | `99d8c8ad4f4a534d0b061b249a8b4ca20b6c9dce` (PR #181 remains open) |
| `vg-recovery-pos-hubtel-fees-20261120` | `8ed150127b90b674240f5c69c395696cf7778779` (fee overlay; PR #182 merged equivalent behavior) |
| `vg-recovery-pos-otp-lockfix-20261122` | `3a55b4f24479042e7d3e626da97d8fd77ebdd155` |

Other source commits listed below are reachable from GitHub `main` history. Short SHAs are the verified commit prefixes; the full commit objects remain available in the repository history.

## Legacy portal runtime snapshots

| VPS directory | Source commit / recovery anchor |
|---|---|
| `varietygroceries-portal-admin-guides-06091d1-20261122` | `06091d15b72079eaa4c95db0d32eb2d3fc82a47d` |
| `varietygroceries-portal-admin-price-20261124` | `23692b33bad8259935a2ae3687583c3b406b415f` |
| `varietygroceries-portal-catalog-fix-20261123` | `ffabc28` (mainline catalogue price/API fix) |
| `varietygroceries-portal-compact-hero-794bcea-20261122` | `794bceae76ded4cb93ff34adfe228d77da020308` |
| `varietygroceries-portal-dates-c35cd88-20261122` | `c35cd8855540a36ed20d74bf35c636cdcf6cedb5` |
| `varietygroceries-portal-footer-d7eb01e-20261121` | `d7eb01ea2e8dc7e25f66b2b1bcf0318964ab5a31` |
| `varietygroceries-portal-footer-row-022d955-20261122` | `022d955a1c97a7d28d5587cf7627e6bc83704c64` |
| `varietygroceries-portal-hubtel-safe-107fc4f-20261117` | tag `vg-recovery-portal-hubtel-safe-20261117` |
| `varietygroceries-portal-hubtel-stage-5491557-20261117` | tag `vg-recovery-portal-hubtel-stage-20261117` |
| `varietygroceries-portal-human-dates-691223d-20261122` | `691223d64e0890e14a1f6d624243cea5a3acebfd` |
| `varietygroceries-portal-integrations-20261122` | `b4693f9b71febde3c283b30da51f6e7227d058b0` |
| `varietygroceries-portal-otp-e9600d7-20261121` | `e9600d7286573e90b211e877d3233c578f1fa189` |
| `varietygroceries-portal-payment-key-20261121` | tag `vg-recovery-portal-hubtel-safe-20261117` (same source commit `107fc4f`) |
| `varietygroceries-portal-public-manual-20261122` | `8a346a9` (public full-system manual commit) |
| `varietygroceries-portal-track-number-46beb48-20261121` | `46beb48c623048f20e3f4ef4695dd9f4de336fc7` |
| `varietygroceries-portal-track-otp-1e91ad2-20261121` | `1e91ad2b26368579e958a7fff3645dff1c0d0fcf` |
| `varietygroceries-portal-track-retry-969924f-20261122` | `969924f52b267e8ac5ca27271415e5a3f3d64477` |

The active `varietygroceries-portal-fd86811-uat-attendance-20261115` is deliberately excluded from retirement. Its local UAT overlay commit is `fd86811704eb32d9de6953b989f1fd530fdaf905`; its constituent changes are already represented by merged PR #91, PR #92 and PR #100. The running release remains on the VPS while the canonical portal uses RC56/RC55.

## POS staging API snapshots

| VPS directory | Source / overlay provenance |
|---|---|
| `varietygroceries-pos-staging-api-hosted-enabled-20261121` | Base `5491557`; overlays `99d8c8a` and `8ed1501` |
| `varietygroceries-pos-staging-api-hubtel-5491557-20261117` | Base `5491557` |
| `varietygroceries-pos-staging-api-hubtel-fees-8ed1501-20261120` | Base `5491557`; overlays `99d8c8a` and `8ed1501` |
| `varietygroceries-pos-staging-api-hubtel-readiness-99d8c8a-20261120` | Base `5491557`; overlay `99d8c8a` |
| `varietygroceries-pos-staging-api-otp-d96fc43-20261121` | `d96fc431637b1b0594ff0ac9b97d698f26f790cc`; retain as previous configured runtime |
| `varietygroceries-pos-staging-api-otp-lockfix-3a55b4f-20261122` | tag `vg-recovery-pos-otp-lockfix-20261122` |
| `varietygroceries-pos-staging-api-payment-key-20261121` | Base `5491557`; overlays `99d8c8a` and `8ed1501` |
| `varietygroceries-pos-staging-api-track-limit-1db444f-20261122` | `1db444f9eca1e5112c533caa3dbd1707e76f98b8` |
| `varietygroceries-pos-staging-api-track-number-46beb48-20261121` | Base `5491557`; overlays `99d8c8a` and `8ed1501` |

The associated `varietygroceries-api-price-fix-20261122` is an 8.7 MiB compiled API overlay whose `node_modules` is a symlink into the `track-limit` release. It is not an independent service runtime; its source is represented by the mainline price/catalogue fixes around `d99d82c`/`ffabc28`.

## Retirement gates

Only inactive portal snapshots and inactive POS API overlay snapshots may be retired after the deployment lock, process/open-file references, effective systemd configuration, Nginx routing, symlinks, protected-file scan and GitHub source anchors are rechecked. Keep all current and previous runtime roots listed above. Never delete the active API, active legacy portal, RC55/RC56, POS staging databases, uploads/media, environment files or unique uncommitted source work.

## 2026-12-03/04 executed legacy release retirement

Twenty-six inactive legacy release roots were retired after source recovery and runtime-safety checks. The five remaining release roots are the current/previous production API, active legacy portal, previous POS staging API and POS staging web source/build snapshot. The canonical public portal retains RC56/RC55 separately. Exact retired directory names, pre-retirement sizes, source anchors and post-cleanup verification are in [VPS_CLEANUP_EXECUTION_20261203.md](VPS_CLEANUP_EXECUTION_20261203.md).
