# Validation record

## Current single-package prototype

### Native candidate and single-file archives (2026-12-18)

The local candidate is `.lab/arrchive-native-candidate`, a detached worktree
at `591e1120b5e888b2b678147fe2dc80ae254f864a`. Its complete package directory
matches that revision. The local edits update validation, the fixture controller
and documentation. It includes gateway, Arrchive, Jellyfin, Seerr, Radarr,
Sonarr, Prowlarr and qBittorrent. It has no automatic archive extraction.
The development line remains `feat/single-app` at `ee384b4` plus local changes.

| Local package | Services | Routes | Catalog | Unit | MOS runtime | Native installation |
| --- | ---: | ---: | --- | --- | --- | --- |
| Candidate 0.4.3 | 8 | 7 | passed | 26 passed | passed | not run |
| Experimental 0.5.0 | 9 | 7 | passed | 26 passed | failed on service count | not run |

Target MOS `0.25.0` at `995b4bbf28e0d8f8b42456ec2840b8ed9eb5e2ba`.
The app agent accepts one to eight services and one to eight routes on this
revision. Regression tests run the MOS projection and pure app-agent validator
with synthetic configuration and an external package identity. The eight-service,
eight-route control passed. Nine services and nine routes each triggered the
count error when tested independently. The nine-service package passes the
catalog check and exits with failure at the app-agent gate.
The app agent also enforces separate eight-service limits when connecting
packages' networks. The offline Arrchive check exercises runtime requests.
Run `npm.cmd run check` with `MOS_SOURCE_ROOT` pointing to the absolute MOS
checkout and `MOS_PLATFORM_VERSION=0.25.0` from either worktree.

The candidate digest is
`sha256:6220a9cc0de423818c1489b5a305ba8f3f2b2709800681bfaaccb27bec8b6e1b`.
This verifies the local reference contents. The earlier native installation
record remains historical. **Native installation unverified** for this handoff.
The experimental package digest is
`sha256:a9be532a68956098c8a5fafe7c9002a8b4022de3a5fad36a9439e6a0dbd7ebc3`.

The [single-file archive reproduction](SONARR-SINGLE-FILE-ARCHIVE.md) covers
the current stable Sonarr pin. Its completed-download client uses the
single-file torrent's `content_path`. The library import rejects the archive
extension. Radarr can use the subfolder in `root_path` on this qBittorrent
version. Sonarr's upstream fix is in the v5 beta line, so the stable package
pin remains in use.

Fresh Docker Desktop runs used the explicitly selected `desktop-linux`
engine and the [generated-media fixture](../tests/lab/README.md#current-single-package-prototype),
with `ARRCHIVE_WORKFLOW=1` and `ARRCHIVE_INDEXER=1` for every case.
The first Storage Saver TV RAR run completed download and timed out waiting
for automatic Sonarr import. A repeat captured the extractor in `extracted`
state, the adjacent MP4 in Sonarr's filesystem, and Sonarr's `importPending`
warning on the RAR output path. The Balanced movie ZIP control passed with the
full authentication cycle. It verified the selected profile, file identity,
hardlink import, Jellyfin byte-range streaming and preservation of the
library video and seeding archive after extractor restart and cleanup.
The Storage Saver TV ZIP comparison reproduced the same Sonarr warning for a
ZIP output path after extraction. Storage Saver movie RAR passed the same
download, extraction, hardlink, streaming and restart/cleanup checks as the
movie ZIP control. Each run cleaned up its fixture resources. Browser playback
was not run.

Each cell below is an independent generated-media case. The candidate runs
plain video only. The broader experimental matrix is gated by the failing
single-file TV archive regression.

| Media | Preset | Candidate plain | Experimental plain | Experimental ZIP | Experimental RAR |
| --- | --- | --- | --- | --- | --- |
| Movie | Storage Saver | passed | not run | not run | passed |
| Movie | Balanced | passed | not run | passed | not run |
| Movie | Blu-ray | passed | not run | not run | not run |
| TV | Storage Saver | passed | passed | failed | failed |
| TV | Balanced | passed | not run | not run | not run |
| TV | Blu-ray | passed | not run | not run | not run |

The Windows runs used the local `.lab/handoff-run.ps1` launcher to run
`node tests/lab/single_package.cjs` in the trusted disposable controller.
All six candidate cases verified automatic release selection, the selected
profile, generated file identity, hardlink import and Jellyfin byte-range streaming.
The candidate's Balanced movie case also passed the full authentication cycle,
service restart and fixture credential-log checks.
The per-case logs are under `.lab/handoff-*.log`. The catalog and unit output
for both worktrees is in `.lab/handoff-{candidate,development}-check.log`.

### Archive extraction prototype - 2026-12-16

Local package 0.5.0 adds digest-pinned Unpackerr 1.1.1 as a ninth background
service. No code was pushed and no maintainer message was sent.

- Local package checks and all 22 unit tests passed.
- The isolated Balanced movie/ZIP workflow passed automatic Prowlarr release
  selection, qBittorrent download, extraction, hardlink import and Jellyfin
  playback. Extractor restart and subsequent cleanup preserved the imported
  video and the unchanged original seeding archive.
- The same run passed private read-only monitoring, account provisioning/repeat,
  shared-session gateway/downloader checks, all quality presets, original-title
  profile preservation, password rotation, partial-reset recovery, disabled-user
  rejection, restart persistence, credential-log checks and complete cleanup.
- Testing reproduced an import failure for a single-file movie archive torrent
  using the original download layout. The managers' supported qBittorrent
  Subfolder content layout (value 2) resolved the Radarr case. Existing torrents
  are not moved. This does not resolve every Sonarr archive case (see below).
- Native backup ec4e9128-f465-4fea-b98d-e750429663b2 completed and its integrity
  validation passed before the attempted update.
- MOS staging's app agent rejected the native update because it limits runtime
  requests to eight services. Rejection occurred at the build boundary before
  switching the installed runtime; the lab remains on 0.4.3. Checksums of the five
  configured sources and existing Radarr/Sonarr quality profiles were unchanged.
- After HP access was withdrawn, the remaining runs used only this computer's
  Docker Desktop Linux engine, with separate fixture containers, volumes and
  networks and no published application ports.
- Blu-ray/movie/ZIP passed automatic request, source synchronization, download,
  extraction, hardlink import, Jellyfin indexing and byte-range streaming.
  Extractor restart and cleanup preserved both the library video and unchanged
  seeding archive. Restart, credential-log checks and fixture cleanup passed.
- Storage Saver/television/single-file RAR failed automatic Sonarr import, despite
  successful download and extraction. Sonarr retained an archive-file output
  path and reported an unsupported `.rar` extension instead of scanning the
  extracted video in the containing folder. The same issue reproduced locally;
  this remains an unresolved acceptance failure, not a passing archive test.
  Both local runs cleaned up their own resources. No copyrighted video was used.
- Native deployment is paused by user instruction; MOS was not modified. A
  nine-service native deployment has not been qualified. HP's temporary catalog
  source `src-81501dc7d48e` remains registered; its removal is deferred because
  the lab is now reserved for another agent. No further HP access is authorized.

### MOS OIDC integration - 2026-12-15

Local packages 0.4.2 and 0.4.3 add opt-in MOS owner sign-in and a pinned Jellyfin OIDC
plugin with explicit issuer/subject links to the existing owner. Household
password sign-in remains available. No GitHub push or maintainer message was made.

- Catalog/package checks and all 22 local tests passed.
- The isolated eight-service package passed the generated-media request, source
  sync, download, hardlink import and Jellyfin byte-range playback workflow.
- The same run passed account provisioning/repeat, shared-session and downloader
  spoof rejection, quality presets, source setup idempotence, independent logout,
  Quick Connect, password rotation, partial-reset recovery, disabled-user rejection,
  restart persistence, credential-log checks and complete fixture cleanup.
- Native update 0.4.1 to 0.4.2 preserved instance identity, configuration, machine
  secrets and the selected media folder. Native browser checks passed MOS owner
  sign-in to the project, four admin interfaces and the existing Jellyfin owner.
- Jellyfin password login still worked after OIDC login. Official Quick Connect
  paired a TV as that same owner. Opting out disabled the Jellyfin provider while
  preserving password login; opting back in restored project owner sign-in.
- The native credential scan checked eight services and 937 state files: no test
  password in plaintext state and no machine key in service logs.
- A string/numeric enum mismatch found during native testing was corrected in
  0.4.3 with an idempotence regression test. Native update to 0.4.3 preserved
  the same configuration, machine secrets, instance and media placement. The
  complete OIDC browser run passed again, including password-reset rejection of
  both an existing project OIDC session and the native Jellyfin SSO token.
- The final native credential scan checked 939 state files and all eight service
  logs, with no plaintext test password or machine key in logs. The temporary
  development catalog source was removed after testing.
- Five core-app installation records matched the earlier lab baseline. The
  separate Hermes app had a changed instance/version, so whole-server equality
  was not established. No Hermes change is part of this work.
- The MOS Linux unit suite passed all 1,797 tests as a non-root user. The lab
  snapshot still fails the release-metadata gate: VERSION says 0.25.0 while stable
  release metadata says 0.24.0 and there is no 0.25.0 changelog section. These
  functional results are not release qualification.
- Final native shared-session browser regression passed viewer restrictions, TV
  pairing, viewer password revocation, source-setup permissions, manager deep
  links, downloader spoof rejection, live reconnects, cross-origin protection,
  role revocation, local logout and authentication-service outage/restart.
  Desktop/mobile screenshots showed no horizontal overflow or missing logos.
  Three further credential scans were clean; disposable accounts were removed.
- MOS staging has known provider logout/revocation gaps. Seerr retains its
  independent session; no preview OIDC release or cookie workaround is shipped.

### Public source presets - 2026-12-12

Package 0.3.4 introduced two explicit, administrator-only public-source presets
and retained manual Prowlarr management. Package 0.3.5 fixes a description separator
found during mobile screenshot review. Policy and limitations are documented in
[SOURCE_PRESETS.md](SOURCE_PRESETS.md). No catalog push or public message was made.

- Catalog validation and all 12 local tests passed. New tests cover failure
  isolation, duplicate avoidance across retries/presets, authorization revocation,
  single-job behavior and changed upstream secondary hosts.
- Unsaved tests against lab Prowlarr 3.1.0.5799 passed for showRSS, SubsPlease,
  Anime Tosho, Nyaa.si and YTS. Internet Archive timed out; EZTV and 1337x failed
  native validation on this connection. Before/after source records were identical.
  These tests saved nothing and requested no sync or media download.
- The isolated eight-service 0.3.4 package passed real Prowlarr test/save/sync and
  repeated setup against a private Torznab fixture, without duplicate records.
  A Seerr request downloaded generated test bars through qBittorrent, automatically
  imported via Radarr with hardlinks, and played through Jellyfin byte-range streaming.
- The same run passed account provisioning/repeat, quality presets, shared-session
  gateway checks, downloader proxy spoof rejection, read-only media access,
  independent logouts, Quick Connect, password rotation, partial-reset recovery,
  disabled-user revocation, restart and credential-log checks. Fixture cleanup passed.
- Native MOS update 0.3.3 to 0.3.4 preserved the instance, selected media folder,
  configuration and machine secrets, and verified the installed package digest.
- Native HTTPS browser checks passed preset visibility, viewer denial, invalid
  preset and cross-origin rejection, without adding owner sources. The full suite
  also passed live Servarr interfaces, qBittorrent, mobile overflow/image checks,
  reconnect, role revocation, logout and fail-closed authentication outage checks.
  Three scans each inspected eight services/logs and 752 state files without
  finding generated plaintext passwords or machine keys in logs.
- Native patch update 0.3.4 to 0.3.5 passed the same configuration/digest/folder
  preservation assertions. A focused desktop/mobile browser recheck verified all
  eight source descriptions, both buttons, corrected punctuation and no horizontal
  overflow. No source button was pressed on the owner's installed stack.
- Final before/after hashes matched for existing sources, movie/series records,
  quality profiles, player users/key and downloader account; Balanced remained set.
  Temporary users were cleaned up and the development catalog source removed.

The owner's single source, one movie, Balanced profile and credentials were not
used for generated downloads. Native backup `a390adcb-63fb-4662-8814-e77f362f97c0`
completed before updates and passed integrity validation
`84c757ae-d912-4c04-8b8e-dac9f8157bdb`.

The previously reported Seerr retained-session behavior remains an upstream
limitation. Source presets do not change Seerr/Jellyfin authentication or implement
OIDC. Availability, file safety, rights and current operator conduct are not
guaranteed by a passing connection test.

### Password/session lifecycle, downloader and TV access ? 2026-12-12

Package 0.3.3 extends the supported gateway model to qBittorrent at `/downloads/`.
Only the current gateway private IPv4 `/32` is trusted by qBittorrent; forwarded
client addresses and localhost bypass are disabled. The previous downloads host
redirects through the project. Viewer sessions, unauthenticated API keys and
forged proxy headers are denied. Native downloader logout ends that project
session. Jellyfin and Seerr still have independent browser sessions; Watch and
Discover remain public navigation links with that distinction stated explicitly.

MOS account changes persist a revocation epoch before changing credentials.
Partial failure blocks new project sign-ins until a successful retry. All project
users now receive current-identity validation, including viewers, and each login
has its own player token/device. Logout revokes that token. Queued quality writes
revalidate before execution. The authenticated TV section supplies server URLs,
the current username, copy buttons and official Jellyfin Quick Connect approval.
Pairing is restricted to the signed-in user and checks origin, input and attempts.
Upstream logos and full licence notices ship locally; desktop and mobile layouts
were inspected, and the 390px mobile check found no horizontal overflow.

Eight local regression tests and MOS's actual external-package gates pass.
The real isolated eight-service qualification passed account creation/repetition,
manager and downloader session gates, origin/key/header rejection, a native
qBittorrent settings write, independent-session logout, owner-password rotation,
old-password rejection, revocation of native and paired player tokens, viewer
disabling, partial-reset failure/recovery and restart invalidation. The generated
movie workflow passed real Prowlarr synchronization, automatic release selection,
qBittorrent transfer, Radarr hardlink import and Jellyfin byte-range streaming.
It used fixture-generated media and a fixture indexer, never the owner's source.

The expanded log scan found two upstream behaviours: Jellyfin's informational
logout messages include access tokens, and Servarr's general console HTTP errors
can include integration keys. Documented Jellyfin logging configuration now raises
only its SessionManager category to Warning. Supported Servarr console settings
disable the general raw feed while preserving native sanitized file logs. The
final isolated run checked generated passwords, machine keys, test cookies,
Quick Connect secrets and access tokens in console output, plus native manager
log files; all passed and its temporary containers, volumes and network were
removed. No binary patching or database editing was used.

The Seerr bug was independently reproduced: its existing cookie still authorizes
`/auth/me` after the MOS password reset. Explicit Seerr logout invalidates that
session. The installed 3.5.2 API has no supported all-session revocation operation;
this remains an upstream/product limitation, not a passed security requirement.
Jellyfin Web's silent browser handoff needs a plugin/client-storage integration;
Seerr's OIDC preview is not a stable contract. Those SSO extensions are held.
The package reference records the source-setup policy boundary: live Prowlarr
schema/tests can drive a guided installer, but no provider reputation allowlist
or automatic tracker installation has been asserted or enabled.

Native update from 0.3.2 to 0.3.3 passed through MOS's normal update transaction
with an unpublished local candidate, retaining instance identity, stored
configuration/secrets and Media drive placement. Pre-update native backup
`e710aa16-f862-4c76-9726-83ea84e6dd92` passed integrity validation. Actual HTTPS
Chromium checks passed TV pairing as a viewer, temporary-viewer password rotation
and old-cookie/old-password rejection, all four administrative interfaces without
another login, manager live reconnection, protected writes, role revocation,
logout, forged headers and failure when the authentication hub stops. Three
credential scans covered eight services/logs and 748?750 state/config files with
no plaintext generated password or machine key in logs. Temporary users and tags
were removed. The owner's chosen password was never reset; hashes/counts preserve
one source, one movie, zero series, all source fields/profile assignments, player
users/key, downloader account verifier and Balanced. Source status now correctly
flags that the existing source has no automatic movie/series search indexers.
The temporary development source was removed after testing. Final native backup
`9e59df57-e256-4791-8f6b-ebfe2c6e192a` passed integrity validation
`9d650ced-e5ca-40fc-81f5-f8472a7400a9`. After its restart, all eight project
services were running, HTTPS health reported every component ready, all four
administrative containers had no direct host bindings, and MOS route bindings
were loopback-only. The gateway had zero volumes, the downloader retained only
its gateway `/32` trust, and no isolated containers remained. No push or
maintainer message was made.

Evidence: `.lab/auth-cycle-native-update.log`, `auth-cycle-native-browser.log`,
`auth-cycle-owner-before.json`, `auth-cycle-owner-after.json`, the desktop/mobile
screenshots, and `/home/mos/auth-cycle-isolated-qualified.log` on the lab.

### Shared browser sessions — 2026-12-12

Package 0.3.2 adds an internal, unprivileged Caddy gateway with no persistent volumes. Prowlarr, Radarr and Sonarr use their supported `External` authentication method and URL bases at `/sources/`, `/movies/` and `/series/`. Caddy's standard `forward_auth` checks the existing project session before forwarding pages, assets, APIs and WebSocket upgrades. Their former standalone hosts redirect to the project paths. No manager has a directly published host port, no native HTML or login page is rewritten, and no MOS platform change or separate identity provider was introduced. Jellyfin, Seerr and qBittorrent retain their existing sign-in. Relevant upstream contracts are documented by [Servarr](https://wiki.servarr.com/prowlarr/settings) and [Caddy](https://caddyserver.com/docs/caddyfile/directives/forward_auth).

The host-only HTTPS cookie uses `__Host-`, HttpOnly and SameSite=Strict. Session/player tokens remain in memory. Administrator policy is rechecked through Jellyfin with a maximum five-second cache, including on front-page quality changes. The gate rejects viewer sessions, expired/missing sessions, foreign-origin writes/upgrades and manager API keys presented without a project session. Logout blocks new requests. Existing live streams are bounded to one minute, and reconnections reauthorize; this does not claim that logout immediately closes a previously authorized stream. Caddy filters request objects from its diagnostic logs and strips project cookies before forwarding to managers.

All seven local regression tests pass. Real isolated eight-service checks passed fresh account setup/repetition, the actual Caddy authentication gate and legacy redirects, administrator/viewer separation, API-key bypass rejection, origin checks, all quality presets, shared storage/hardlinks, restart and credential-log checks. The generated-media workflow passed Seerr request, Prowlarr synchronization, qBittorrent transfer, Radarr hardlink import and Jellyfin byte-range streaming with the new URL bases. These disposable controllers had their own sources; the owner's configured sources were never used for generated-download tests.

The native lab update went from 0.2.9 to 0.3.0, followed by 0.3.1's consistent role checks and 0.3.2's documentation-only correction. The updater preserved instance identity, stored configuration/secrets and drive placement. It correctly refused the first attempt while the development source was still marked removed; registering the source through MOS enabled the ordinary transaction. The pre-update backup `b16af821-615a-423e-b04f-79b47b601637` passed integrity validation.

Actual HTTPS browser checks on 0.3.1 and the final 0.3.2 passed a single project sign-in followed by direct access to all three unmodified interfaces, deep-link return after sign-in, live SignalR/WebSocket traffic, legacy redirects, protected API create/delete, forged-cookie/API-key rejection, viewer denial, foreign/missing-origin rejection, role revocation on both front-page settings and managers, and shared logout. On 0.3.2, all three live connections also renewed after Caddy's stream limit without another sign-in. Stopping the authentication service denied access; restarting it invalidated the old session. Both generated test passwords were checked across eight services/logs and 734 state/configuration files: no plaintext test password or machine key in logs. Temporary users and tags were deleted afterward.

The owner's password was not reset. Secret-free comparisons preserve the existing one source, one movie, profile definitions/assignments, source fields/settings, player users/key, downloader account verifier and Balanced selection. Managed Prowlarr/Seerr connections use the new internal URL bases. The existing source advertises game/console categories and has no corresponding movie/TV indexers; its configuration was left unchanged. This round does not qualify that provider for media downloads. Final backup `e1876b66-d082-47b7-bccc-bdc788b06d26` and integrity validation passed. Native NTFS visibility, hardlinks, file operations and read-only mounts passed after the backup restart; an earlier attempt overlapped the backup's app pause and was rerun once it finished. No branch or maintainer response has been published.

Evidence is retained locally in `.lab/shared-session-native-update.log`, `shared-session-native-update-final.log`, `shared-session-native-update-qualified.log`, `shared-session-native-browser-final.log`, `shared-session-native-browser-qualified.log`, `shared-session-state-before.json` and `shared-session-state-final.json`, and on the lab in `/home/mos/shared-session-gateway-isolated.log`.

### Upstream storage integration — 2026-12-11

MOS staging `78fd828` now implements `additionalMounts`, ownerless drive mounts through UID/GID 61000, NTFS writes through `ntfs-3g`, and writer containers running as 61000 with their configuration volumes assigned to that identity. The local MOS fork has an isolated `chore/upstream-storage-validation` branch based on that commit. It uses upstream's mount implementation instead of the earlier local amendment; the independent diagnostics, restore-permissions and prepared-install drive-placement fixes remain separate commits. The last fix is still absent upstream and is required for a native installation from an external source to retain its selected drive.

Radarr, Sonarr and qBittorrent no longer set `PUID`, `PGID` or `UMASK`; Prowlarr has no media mount and retains its existing image-managed identity. The isolated harness reproduces upstream's writer identity and configuration-volume preparation. Package validation and all three regression tests pass. No branch, package or maintainer response has been published during this integration.

All twelve MOS workspace gates pass on the final integration branch `cf71623`: 1,701 unit tests passed, zero failed and five were skipped on Windows. The log is retained locally at `.lab/upstream-staging-final-gates.log`.

After the changed SSH fingerprint was verified through the lab console, inspection found a fresh lab installation with an existing core-catalog Jellyfin and a physical USB NTFS drive. The original `/opt/mos/repo` checkout, including its uncommitted storage change, was preserved. An isolated `/opt/mos/project-storage-validation` checkout deploys the integrated branch. Its unpublished 0.25.0 metadata was prepared with MOS's release tool and committed as `b04e873c`; no release or tag was published. All twelve Linux workspace gates passed, including all 1,706 unit tests with zero failures and zero skips. The first version-gate attempt lacked `origin/main` in the single-branch clone; fetching that baseline allowed the remaining gates to pass.

Native testing caught a package defect in 0.2.7: its folder-creation helpers still used `s6-setuidgid abc`, which cannot switch users when MOS already runs the container as 61000. The containers answered health probes, but no manager roots or Jellyfin libraries were prepared. The failed candidate was removed through MOS. Version 0.2.8 (`57140d7`) removes that switch and creates folders as the current writer user. Its fresh native install completed account setup and all seven services without manual media permissions, alternate mounts or config repairs. Version 0.2.9 (`699ba35`) contains the same runtime and corrects the package's outdated NTFS qualification note.

The physical drive `/dev/sdb1`, UUID `20C2CDDCC2CDB676`, opens through `ntfs-3g` as `fuseblk`. The app-owned Media folder reports 61000:61000, mode 0775. The native storage verifier confirms the same source at `/data` in all five consumers, write access and UID/GID 61000 in the three writers, configuration-volume roots owned by that identity, cross-service reads, hardlinks, moves, timestamp/mode operations, and write rejection in both Jellyfin and the hub. It passed again after restoration and update.

Both movie and television workflows passed through the real HTTPS applications: browser request in Seerr, Prowlarr source synchronization, automatic release selection, qBittorrent downloading, automatic Radarr/Sonarr import with source/library inode equality, Jellyfin indexing, byte-range streaming and browser playback advancing beyond two seconds. Television used an actual season selection. Only generated blue-video/sine-audio fixtures were downloaded; public titles were used solely for metadata matching. Both runs removed their sources, requests, torrents, manager entries and media afterward.

Native drive Eject and Use-again passed with unchanged state. An actual reboot changed the boot ID from `b4f550e4-f961-42a4-88a8-2026f24ba6fe` to `bc7cc162-4b21-42b7-be5b-465d7bd975b3`. TPM vault unlock, drive mounting and app startup recovered without manual intervention. Comparisons preserved quality/profile IDs, media roots, integration-key hashes, all volume names/owners/modes and the original core Jellyfin's volume identities and key hash.

The native 0.2.8 backup `26122312-3395-49c2-a27d-4f548b69f42b` passed integrity validation. The project was then uninstalled through MOS; its seven containers and eight configuration/cache volumes were verified absent. A marker created on the media drive after the backup remained. Native restore job `2ebbfdba-97e5-4222-b470-90606a5fb0c5` succeeded with both apps and all ten volumes matching, zero warnings and no interrupted-restore flag. The complete state fingerprint, including volume-root ownership and the existing core Jellyfin, matched the pre-test baseline. The post-backup media marker survived restoration and was removed after verification.

The native 0.2.8 → 0.2.9 update passed the candidate/confirmation gate, build, activation and completion stages. Its lab-only download fixture supplied the locally committed candidate; normal source registration and native update checks remained in force. Instance identity, configuration/secrets and folder placement were preserved. After recovery and update, native account reset, all three quality presets, Prowlarr browser sign-in, persistent settings, real Watch/Requests routes and mobile overflow checks passed. The credential scan checked seven services/logs and 734 state/configuration files: no plaintext generated password and no machine key in logs. The temporary source registration was removed afterward, since the public branch still lacks these unpublished changes.

The final state has zero player items, manager titles, requests, torrents and sources, with Balanced selected. App passwords used for testing were generated in memory and discarded; the owner can choose a new one through MOS's app settings. The original Jellyfin remains installed separately. Final 0.2.9 backup `644ca5c5-195c-4096-80be-80d4b61f2fb1` and its integrity validation passed, and all services were left running. The installed Git/LF package digest is `sha256:194bbe044fa74e51e27f58cd006d45b01477e4ab36b36e996bd71594cb680ee7`; raw Windows working-tree digests differ with line endings. Key local evidence is retained in `.lab/upstream-native-install-028.log`, `upstream-native-movie.log`, `upstream-native-tv.log`, `upstream-native-storage-final.json`, `upstream-drive-lifecycle.json`, `upstream-reboot-proof.json`, `upstream-restore-result.json`, `upstream-native-update.log`, `upstream-final-check.log` and `upstream-final-backup-validation.log`.

These upstream-storage results qualify the amd64 HP lab and its physical NTFS drive. Earlier exFAT results below used the preceding implementation. New-policy exFAT/FAT32/SMB, arm64, hardware transcoding, real source-provider accounts and physical unplugging during a write were not qualified in this round.

### Earlier single-package qualification

The 2026-12-06 architecture change follows the maintainer's response on MOS PR #377. The active catalog now contains one Arrchive app with seven services: the front page and the six included applications, including its own Jellyfin. Earlier independent-app and cross-app-storage results below are historical and do not establish native installation of this package.

Fresh isolated Linux/Docker runs on the HP lab passed real-image builds, readiness, repeated administrator provisioning, front-page authentication, ordinary-user access with settings changes refused, all three quality presets in both managers, unchanged profile definitions, cross-container file visibility, source/library inode equality, kernel-enforced read-only Jellyfin access, hub restart with session invalidation, and checks for generated passwords/machine keys in the seven service logs.

The isolated generated-movie fixture passed Seerr request, Prowlarr source synchronization, automatic release selection, qBittorrent downloading, Radarr hardlink import, Jellyfin indexing and a 65,536-byte HTTP 206 stream. The isolated generated-television fixture subsequently passed the corresponding Sonarr episode path, plus actual Chromium playback beyond two seconds. Its series retained its original assigned profile after another quality change. The final isolated television run also passed the real front page's public Watch link, administrator sign-in, quality saving, mobile overflow and page-error checks. Both successful workflows removed their own containers, configuration volumes, network and temporary files.

Testing caught and fixed restrictive temporary-folder group permissions in the harness, repeated Seerr login incorrectly resubmitting its already-configured hostname, and an inaccessible quality-control label. The installed Chrome executable failed to launch on this laptop; the final successful browser check used Playwright's bundled Chromium. Movie browser playback was not qualified in that round; its successful check was the API stream. Native qualification results follow separately below.

The maintainer accepted `additionalMounts` in principle in [MOS issue #378](https://github.com/rpuls/my-own-suite/issues/378#issuecomment-7499334791) and requested minimum version 0.25.0 alongside writable folders. This amendment has not been released. An unpublished local implementation and native tests exist, as described below. Official MOS ignores unknown manifest fields, so overriding that guard would leave required mounts absent. The isolated bind-mount harness is a test fixture, never an installer or a production workaround.

### Native qualification attempt — 2026-12-07

A minimal MOS branch based on upstream staging `c3d8397` implements the optional intra-package mount mapping, independently of the retired cross-app grants and pack coordinator. This attempt used an unpublished 0.26.0 lab build at `0784245`. All twelve workspace gates passed: 1,697 tests passed, zero failed and five were skipped on Windows. The separate lab release metadata was prepared with MOS's release tool; no branch, tag or release was published.

All thirty previously installed lab apps were removed through MOS. The published Arrchive 0.2.0 candidate passed the external catalog gate and entered the native install job. Testing exposed two defects:

- The non-root hub could not read source files copied from MOS's restrictive snapshot. Arrchive 0.2.1 explicitly makes its image's static code readable. A fresh seven-service isolated regression using mode-0640 build inputs passed repeated account provisioning, authentication, all presets, hardlinks, read-only Jellyfin access, restart/session checks and bounded credential-log checks, then cleaned up its resources.
- After staging an external package, MOS's install job discarded the selected drive because it treated the prepared instance as already installed. A separate local platform fix records the placement and regenerates projections atomically. It also refuses to apply a runtime requiring storage before placement. Its 72 app-service tests and all twelve workspace gates passed.

The fixed, locally committed Arrchive candidate (`f82e936`, package 0.2.1) was staged through MOS's native candidate validator and snapshot service, running as the same user as Suite Manager. The ordinary HTTP install job then started all seven services. Docker inspection verified one identical physical folder mounted read-write into Radarr, Sonarr and qBittorrent and read-only into Jellyfin and the hub. Only the three writers received supplementary group 61000. This establishes native projection and mount enforcement, not a completed installation.

**Blocking result:** on Ubuntu kernel `6.8.0-151-generic`, the lab's loopback NTFS test drive mounted through `ntfs3` with `uid=0,gid=61000,fmask=0113,dmask=0002`, but the app folder remained root:987 with mode 0770. An actual UID-1000/GID-61000 container write-access check failed. A newly created diagnostic directory also retained its creator's group 0 rather than the configured drive group. Native Eject and Use both succeeded but did not change those folder permissions. The account command therefore could not finish preparing the library. Diagnostics created and removed only their own temporary directory.

This exposes a mismatch between the staging writable-drive policy and observed NTFS behavior, beyond the additional-mount mapping. It does not establish that every NTFS disk or kernel behaves identically. No recursive ownership changes, world-writable permission workaround, root application override or custom production mount was applied. A MOS-level filesystem/permission decision is required before continuing native end-to-end qualification.

At the end of this attempt, native browser setup/playback, update and backup/restore remained unqualified for this single package. The isolated regression is not evidence that native NTFS works. The local fixes and evidence had not been pushed or sent. The later authorized discussion and new diagnostics follow.

### Maintainer follow-up and fresh-drive diagnosis — 2026-12-08

The maintainer requested a 0.25.0 version guard. The local MOS feature branch now implements that guard, including the schema, manifest reference and boundary test. All twelve workspace gates passed again: 1,697 tests passed, zero failed, five Windows skips. Package 0.2.2 uses the agreed minimum version; the guard must not be bypassed on a MOS build lacking this amendment. The lab platform includes this change at `0b76461`, while retaining its older unpublished 0.26.0 lab release metadata.

The requested old-folder diagnostic found NTFS extended attributes `$LXUID=0`, `$LXGID=987` and `$LXMOD=040770`. Group 987 is the lab's `mos-agent` group. The installed app-agent unit runs as root:mos-agent with `UMask=0007`.

A newly formatted 2 GiB NTFS loop image (UUID `165BB85C49206541`) was opened through MOS's native Use action with the writer-group/mask mount options. It had no project folders or extended attributes before installation. The native 0.2.1 candidate created its media folder as root:987, mode 0770, with those same extended attributes; the UID-1000/GID-61000 container could not write. This rules out earlier prototype metadata as the sole explanation on this lab. The unsuccessful installation was interrupted by restarting Suite Manager, then removed through MOS before the next test; no account or playback success is claimed for NTFS.

A bounded comparison created a new empty directory under the same root:987/umask-0007 process context on each fresh filesystem. On NTFS, the directory retained root:987/0770 and a non-root container write failed. On a fresh exFAT loop image (UUID `7FFF-E1A4`) opened through MOS, the same operation produced root:61000/0775 and the same container successfully created and removed a file. Both probes removed their own empty directories. Host UID-1000 access is not a suitable bind-mount check because the host mount-parent directory is separately protected; this write comparison ran inside actual Docker bind mounts.

The NTFS behavior reproduces without project-specific startup code, matching the native agent's creation context. This is diagnostic evidence, not a filesystem permission workaround. No stored NTFS attributes were removed, and no ownership, mode, root application override or custom production mount was applied. Both disks are loop images, not physical USB-drive qualification.

### Native exFAT qualification — 2026-12-08

The locally committed 0.2.2 package (`a319894`) was staged through native candidate validation and snapshot services and installed on the fresh exFAT drive through the ordinary HTTP install job. Account setup, runtime, HTTPS address and Homepage steps succeeded. Chromium checks of the real HTTPS routes passed administrator sign-in, all three presets, saved balanced quality after reload, the source prompt, Watch/Requests destinations, mobile overflow and page-error checks. The generated app password remained in memory.

Native inspection verified one identical media folder in all five mounted services, writer group 61000 only on Radarr/Sonarr/qBittorrent, and read-only mounts for Jellyfin and the hub. A UID-1000/GID-61000 downloader created and removed a probe file that every service could read; neither reader could modify it even when its command ran as root.

Both native generated-media workflows passed Seerr requests, Prowlarr synchronization, automatic release selection, qBittorrent downloads, automatic manager imports, Jellyfin indexing and 65,536-byte HTTP 206 streams. exFAT does not support hardlinks: the checks verified distinct source/library inodes and identical full-file SHA-256 contents instead. This exercised the managers' ordinary copy fallback without changing their configuration. Both checks cleaned their tracked source, request, media record, library entry, torrent and player cache artifacts while leaving the installation intact.

Television playback through the actual HTTPS Watch route advanced beyond two seconds in Chromium after ordinary Jellyfin sign-in. The initial browser coordinator read the asynchronously populated Watch link too early; its retry added an explicit link-readiness wait and bounded browser action timeouts. The original coordinator reports that earlier harness error, while the separate successful retry and remote workflow/cleanup results establish the actual playback. Native account reset also passed repeatedly through MOS, with fresh generated passwords held only in memory.

A bounded credential scan passed across all seven service environments/logs, their configuration volumes, installed snapshots and Suite Manager state (750 files). It found no generated plaintext app password in those locations and none of the collected machine keys in service logs. This does not cover media, encrypted backup contents or unrelated apps.

This establishes native installation, browser settings and television playback on the exFAT loop drive, plus the movie API stream. It does not fix or qualify NTFS, and the staging step used an unpublished local candidate rather than downloading a public revision. Movie browser playback, update, full-suite recovery, reboot and physical-drive behavior remain separate qualification gaps. No code or new maintainer message was published in this round.

### Lifecycle and failure-experience improvements — 2026-12-08

Package 0.2.6 checks readable media and writable configuration before changing accounts; quality changes also require writable configuration before changing the managers. Unreadable media returns a non-retryable account failure. The runtime health probe deliberately remains a mount-presence/component-availability check, because rejecting storage permissions there would consume MOS's fifteen-minute startup wait before the account command could explain the permanent problem. The full native 0.2.4 NTFS install reached its account step and failed in 0.172 seconds there, after the ordinary runtime build/start; this does not mean the entire install takes less than a second. A separate real-container read-only-configuration check of 0.2.6 refused setup in two seconds without network access or account changes.

Watch and Discover links are rendered into HTML and work without JavaScript. Source/service status refreshes on return and every fifteen seconds without overwriting an unsaved quality selection. Session expiry returns to settings sign-in, and failed/network responses use bounded messages. Native browser checks passed wrong-password retry, preservation of an unsaved choice, a real stopped-Prowlarr outage and recovery, session expiry, mobile layout and restarting the entire package.

The native update harness replaces only the unpublished candidate's network-download step, then uses MOS's constrained candidate reader, comparison token and ordinary update transaction. Updates 0.2.2 → 0.2.3, 0.2.3 → 0.2.5 and 0.2.3 → 0.2.6 passed with the installed identity, configuration/machine-secret fingerprint and media placement preserved. This does not qualify public-source discovery of unpublished commits. `native_update.cjs` refuses dirty package contents and verifies the before/after state.

The full install failure also exposed MOS discarding classified error details in background jobs. A separate `fix/app-job-diagnostics` branch preserves them and displays them through the existing `AdvancedPanel` on failure. All twelve workspace gates passed on that branch (1,693 tests passed, zero failed, five Windows skips). The deployed fix was tested through the real failing NTFS install job and the owner browser, including mobile overflow: the drive-permission explanation remained visible. This is independent of the additional-mount contract.

Native backup `7df1dd4f-ab0a-4ca7-b2fd-7041dae74395` (package 0.2.3) passed integrity validation. The app was uninstalled through MOS, leaving no app containers or configuration volumes, while a media marker created after the backup remained. Restore initially matched one app and eight volumes with no warnings and restored readable accounts/settings/keys, but a subsequent account reset found a real write failure: the configuration volume root became root:root, while its files retained UID 1000. The earlier read-only state comparison was insufficient to establish working recovery.

The original encrypted snapshot still records UID/GID 1000 for that directory. A separate `fix/restore-folder-permissions` branch changes the Restic restore to recover the directory itself, then move it into the empty destination; it does not guess an application's UID or manually adjust app data. A real pinned-Restic regression preserved UID/GID 12345, mode 2770, a user extended attribute and the directory timestamp, then a non-root process successfully saved a file. It also exercised a source name containing spaces and brackets. Unit checks cover existing-target refusal and failed-download cleanup. All twelve workspace gates passed on that branch (1,694 tests passed, zero failed, five Windows skips).

Repeating the native restore from the same existing backup with that fix recovered the configuration root as 1000:1000, writable by the non-root hub. MOS again matched one app and eight volumes with no verification warnings or interrupted-restore flag. The following update to 0.2.6, actual account reset, Seerr browser sign-in and generated-movie browser playback passed. No manual app-volume ownership workaround was applied. A complete fresh isolated 0.2.6 regression also passed repeated account provisioning, administrator/viewer access rules, all presets, hardlinks, read-only enforcement, restart and credential-log checks, then removed its resources.

An actual HP reboot changed the kernel boot ID, automatically unlocked the encrypted vault and preserved the package digest, account, Jellyfin user ID, settings, machine-key fingerprint and volume names. That round explicitly reattached the loop-image drive fixtures through MOS after reboot; it was not physical USB-drive qualification.

The combined platform branch `chore/lab-qualification` contains all three independently prepared changes. Its twelve workspace gates passed with 1,701 tests passing, zero failures and five Windows skips. The lab runs the combined code at `4da1763`, retaining unpublished 0.26.0 lab release metadata. No branches, tags, releases or maintainer messages were published in this round.

### Final owner walkthrough state — 2026-12-08

After the recovery fixes, the native 0.2.6 generated-movie workflow passed again, including ordinary Seerr browser sign-in and actual Jellyfin HTTPS playback. The television run additionally submitted its request through Seerr's real owner page: selecting Season 1, retaining the configured quality default and confirming the request. Prowlarr synchronization, automatic release selection, download, Sonarr copy import, Jellyfin indexing, byte-range streaming and browser playback all passed. These were locally generated blue videos with a test tone, using real titles solely for metadata matching; no film or episode was downloaded from an external provider. Normal metadata/posters and software images were fetched.

Browser automation initially missed Seerr's required season-selection step and then its custom checkbox markup; these were harness failures, not changes to Seerr or production bypasses. A preflight also correctly refused a stale series entry brought back by the older backup. Only the known generated fixture's metadata was removed after proving that its media path did not exist. The fixture now tracks the parent series and verifies its absence during cleanup, as well as removing the episode, request, source, torrent and generated files.

A fresh 64 GiB exFAT lab image (`7B77-5A8D`) replaced the small regression disk for the walkthrough. The regression installation was removed through MOS, then package 0.2.6 (`7caf16e`) was freshly staged and installed on that empty drive through the ordinary install job. Native owner browser checks passed settings sign-in, all quality saves, persistence after reload, public Watch/Requests links, mobile layout and Prowlarr sign-in. The old regression images were ejected and forgotten through MOS, detached, and retained only as backing files for diagnostic evidence.

A lab-only startup fixture attaches the media and backup images after the vault opens and invokes MOS's own storage-attach units. It performs no custom mounting or permission adjustment and is not shipped with the app or MOS feature. A subsequent actual HP reboot returned both images and the app without a manual reattach step. The account, Jellyfin user ID, settings, machine-key fingerprint, package digest and volume names matched the pre-reboot state. This qualifies the disposable virtual-drive fixture, not physical USB hardware or arbitrary filesystems.

Post-reboot native browser checks again passed all quality saves, Prowlarr sign-in and Seerr sign-in. The generated test password was absent from seven service environments/logs, their configuration volumes, snapshots and Suite Manager state (730 files), with no collected machine key in service logs. The final library, manager collections, requests, torrents and source lists were empty, and quality was balanced. The installed snapshot remains available; the outdated public development source was removed so it cannot offer an older broken candidate during the walkthrough.

Final native backup `91284d50-066b-485b-aa61-3ed85e2e3b6e`, labelled for the clean 64 GiB walkthrough, passed integrity validation. The app was left installed and running; no generated media, requests, torrents or search sources remain. The owner can choose an app password through MOS's existing Settings → Set a new password action.

The remaining release blocker is the NTFS permission policy awaiting maintainer direction. No production NTFS workaround or public push was applied, and no new comment was posted to the maintainer. Source selection/credentials and the final product name remain owner choices.

## Upstream MOS synchronization

On 2026-12-05, the private fork merged upstream `staging` commit `c3d8397197fc0db686cde7f8a4a517fa268ffcad`, which replaces app cards with source-grouped rows and retains installed external apps with their publisher. The pack now uses the same shared disclosure row above its source's apps. The merge exposed source-panel clipping of the pack drawer; rendering that overlay through a document-level portal fixed its unreachable approval checkbox.

The merged platform was built and reconciled on the HP lab without reinstalling its apps. Browser checks passed for all five community apps under their source, the pack row and drawer, consent invalidation, simulated fresh-account fields and mobile overflow. No installation was attempted by the check. Workspace validation passed 1,715 unit tests with zero failures and nine Windows skips; the two known unsigned-core-catalog gates remain. MOS changes remain private and no upstream PR was opened.

## Owner walkthrough refinements

Following the owner's 2026-12-05 walkthrough, qBittorrent is mandatory in this pack and the download-method choice is removed. The private MOS interface lists the pack within its external source, uses the existing app-card and detail-drawer layout, and keeps settings and password input together while preparing the access review in place. The quality control uses MOS's shared `Dropdown`, which currently wraps a native select pending the platform's final design-system specification.

`pack_setup_ui.cjs` passed against the deployed lab interface: source placement, existing setup, shared dropdown, removed download choice, invalidation of consent after a choice changes, and mobile overflow checks. A browser-only simulated fresh-account response passed the same-form password check; installation requests were blocked and no app configuration was changed. This does not establish a fresh installation of the revised form. The existing six lab apps were preserved. Canonical platform validation remains at 1,715 passing tests, zero failures, nine Windows skips and the two known unsigned-catalog gates. Shared storage and coordinated installation remain separate provisional proposals; no public MOS PR was opened.

## Native request-quality choices

On 2026-12-05, the native pack passed browser-led changes through **Storage saver (720p)**, **Blu-ray (1080p)** and **Balanced (1080p)**. Each review reused all six installed app identities and requested no app password. Mobile reviews had no horizontal overflow. Independent application-API checks confirmed the corresponding default profile in both Seerr manager connections, valid allowed qualities in all three managed profiles, unchanged existing profile definitions, and an unchanged profile assignment on a tracked metadata-only movie. The fixture request, movie and media record were removed afterward; the lab was left on Balanced.

The recipe updates to Radarr 0.1.4, Sonarr 0.1.3 and Seerr 0.1.4 passed native MOS update transactions. All six machine-key hashes and final network memberships matched their previous values. The original core Jellyfin account, film identity and viewing-history fields remained unchanged. Testing caught Sonarr rejecting a disabled cutoff quality and Seerr rejecting a read-only ID in its update body; both package fixes were applied through those native updates. Seerr reconciles its request defaults periodically; the API check allows up to 60 seconds after a completed pack job.

After returning to Balanced, the updated native pack passed another complete generated-movie request, Prowlarr search, automatic download, Radarr hardlink import, Jellyfin indexing and byte-range stream. Chrome played the imported video beyond two seconds. The workflow exited successfully after automatic fixture cleanup. The group view reported ready with zero page errors and no mobile overflow. This rerun qualifies the new recipes' movie path; the earlier television and recovery results below were not repeated in this round.

The private MOS settings transaction rejects generated/secret settings, stale reviewed values and template or secret references. It preserves account fields, applies the installed snapshot's declared setting through normal runtime projection, and restores the previous setting/runtime on failure. Canonical Windows validation has 1,715 passing tests, zero failures and nine platform skips. Ten workspace gates pass; the two catalog/release gates still fail because the modified core catalog lacks its publisher signature. These results establish basic request presets, not language, HDR, codec or separate 4K policy, or administration-route isolation. No MOS implementation PR has been published.

## Core Jellyfin reuse

The current pack references `catalog: "mos", package: "jellyfin"`. The private MOS fork resolves that package from its own core source, never from bytes supplied by this catalog. Its Jellyfin 0.1.6 candidate retains the original private folders and configuration volumes and adds an optional read-only shared-library interface. An isolated real-image test preserved library IDs, private paths, user preferences and an actual watched-state marker after the shared paths were attached. Repeated setup created no duplicate libraries; writes to shared media were denied and credentials were absent from the log.

The canonical native browser run `20261204-184600-owner-app-jellyfin-password-jellyfin-net` passed sign-in, library discovery, generated-film playback, password replacement with old-password rejection, and the outbound check. Its capture found only the already-declared Jellyfin, TheMovieDb, OMDb and Google receivers for Jellyfin. The generated-media six-service workflow also passed all seventeen checks using this core recipe.

The native pack subsequently completed all twenty setup steps while transitioning from its experimental player to the already-installed core Jellyfin. Seerr 0.1.2 reauthorized against the core server through its supported API. Before/after inspection confirmed that the existing owner ID, library IDs, private media paths, film ID and watched-state fields were unchanged; shared movie and television paths were added to the existing libraries. The owner pack dialog passed desktop and mobile checks without page errors or horizontal overflow. This qualifies the native transition, not a fresh browser-led pack installation or complete-stack recovery. The legacy player recipe was then retired, and the disposable lab's duplicate installation was explicitly uninstalled through the owner API.

## Native full workflow

`tests/lab/native_workflow.cjs` exercised the actual six installed packages, verifying their running digests against their native installed snapshots. A temporary Prowlarr source served generated test video. A Seerr request triggered source synchronization and automatic release selection, qBittorrent downloaded the file, Radarr imported it as a hardlink, and core Jellyfin indexed it and served a byte range. Chrome then signed in through the real Jellyfin hostname and played that imported movie beyond two seconds. Tracked request, media record, movie, torrent, temporary source and cache-file cleanup used the applications' supported APIs and removed only the generated fixture. No configuration volumes, app accounts, networks or storage grants were replaced by this check.

This establishes movie request-to-browser-playback on the native pack. The browser-led installation and television checks below complement it; complete-stack recovery is qualified separately.

## Browser-led installation and television

After creating and validating a native backup, all six lab stack apps were removed through MOS. The browser then installed five fresh apps with **Configure later**, including a fresh core Jellyfin account. Closing the setup dialog and reloading the page did not interrupt the job. The completed pack was changed to **BitTorrent** through its normal choice form: five existing instance IDs were preserved and qBittorrent was installed and claimed. Both jobs succeeded without a configured search source.

A generated television fixture subsequently passed Seerr season request, Prowlarr synchronization, automatic release selection, qBittorrent download, Sonarr hardlink import, Jellyfin indexing and Chrome playback beyond two seconds. Sonarr correctly rejected the initial 114 MB fixture under its unchanged size policy; a longer generated video passed. Cleanup exposed Jellyfin retaining stale metadata after the files were removed. The harness now removes its tracked empty-series metadata through Jellyfin's supported item-deletion API, followed by Seerr's media-deletion API, and refuses to replace matching pre-existing player content. Its revised complete run, including automatic cleanup, passed after native recovery.

The generated browser-install password was absent from all six app environments, logs, configuration volumes, native installed snapshots and Suite Manager state scanned by `native_credentials.py` (1,004 files). The six logs also contained none of the collected machine integration keys. This bounded scan does not establish that unrelated apps, media folders or encrypted backups contain no secrets.

The group view was tested with an actually stopped Prowlarr container and an unavailable native app agent. Desktop and mobile views correctly withheld the ready message and showed stopped or unknown runtime status, then recovered after the native app restart or agent start. No page errors or horizontal overflow occurred. These runtime checks establish container availability, not download-source readiness or every API relationship's health.

## Native full-suite recovery qualification

Restore point `e575135c-695c-4590-8787-373bd07545fc` was created and passed native integrity validation. Seerr was then uninstalled, including its configuration volume and snapshot, and the original generated Jellyfin film was deliberately marked unwatched. Restore recovered all six package digests and machine keys and recovered the original Jellyfin owner and watched-state fields. MOS matched all 31 app identities and 47 managed volumes and reported no verification warnings.

Independent inspection nevertheless found Sonarr missing its downloader network membership. This prevented treating the first reported restore success as complete-stack recovery. The private MOS fix reconnects active approved network pairs after all runtimes exist and fails recovery if that final reconnection cannot complete.

Second restore job `79a4733e-7065-4674-95b4-e14fbf60940e` passed with 31 apps and 47 managed volumes matched, no warnings and no interrupted-restore record. All six package digests, machine-key hashes and actual network memberships matched the original fingerprints exactly. The original Jellyfin owner, library identities, private/shared paths and watched-state fields also matched. New television and movie requests then passed the full automatic download, hardlink import, library indexing and browser-playback workflows on the restored apps. Both revised fixture runs exited successfully after removing their tracked files, sources, torrents, requests and metadata.

This establishes same-server configuration recovery with the media drive still present. It does not establish bare-metal replacement, recovery of media files outside MOS backups, or every optional application combination. The latest canonical Windows run has 1,715 passing tests, zero failures and nine platform skips; ten workspace gates pass and two fail because the modified core catalog still needs its publisher signature. The Linux progress-file tests separately pass all eleven checks without skips.

## Native progress visibility

The real recovery drill found that the backup agent's restrictive umask made its public progress file unreadable by Caddy: the endpoint returned HTTP 204 even while the job was active. The native writer now explicitly sets the intended public-file permissions before atomic publication. On the HP lab the file is mode 0644, Caddy can read it, and the endpoint returns HTTP 200 JSON containing only the existing public-field allowlist. Chrome also displayed live progress without page errors while Suite Manager was deliberately stopped during a native backup; Suite Manager was restarted immediately afterward.

That final backup completed as restore point `56b8633f-6def-4e6a-bf4d-f72e10302f5b`. All six restored apps returned to running state, and the desktop/mobile group view returned to ready without page errors or horizontal overflow. Temporary generated movie and television fixtures were removed; the original watched E2E film remains for the preservation proof.

## Earlier six-community-package prototype

At that stage the catalog contained Sonarr 4.0.20.3014, Radarr 7.0.3.10918, qBittorrent 5.3.1, Seerr 3.5.2, a separately identified Arrchive Jellyfin package, and Prowlarr. Every primary image was pinned to a digest resolved on 2026-12-04. Manifests passed the private MOS fork's structural, semantic and constrained-external-source validators.

All six images built on the HP lab. `tests/lab/package_bootstrap.py` exercised actual isolated containers without published ports or media mounts. Sonarr, Radarr, qBittorrent, Prowlarr and the Jellyfin variant passed fresh readiness, administrator provisioning, repeated account provisioning and checks for generated credentials in logs. Seerr passed readiness and correctly refused account completion before its actual media-server connection existed. That refusal does not establish a working Seerr/Jellyfin integration.

`tests/lab/stack_integration.cjs` then passed with all six real services together: actual account provisioning, Radarr/Sonarr root folders and download clients, Prowlarr application connections, Seerr's media-server and manager connections, shared-file visibility, a read-only player mount, and reconciliation without duplicate integrations. It uses native MOS storage and network adapters with isolated package identities and no published application ports. This is an API integration test, not the owner installation acceptance test.

The published catalog subsequently resolved through native MOS with six packages, one pack and no catalog errors. Its owner-authenticated pack job completed all installation, ten connection, remaining account, and two Homepage steps on the HP lab. Retry retained apps prepared by earlier attempts. Native testing caught and fixed restrictive-build-context script permissions in the Jellyfin recipe, and a generic MOS bug that dropped earlier network memberships when a multi-provider consumer was recreated. The private network fix passed all twelve MOS workspace gates (1,706 passing tests, eight platform skips, zero failures). After deployment, Seerr's actual configuration and connectivity to all three providers passed. The browser displayed the pack dialog without JavaScript errors or horizontal overflow at desktop and mobile widths. A completely fresh browser-clicked installation and browser video decoding remain separate acceptance checks.

The private MOS fork's shared-storage feature passed real NTFS container, owner UI, update, reboot, drive reattachment, provider uninstall and native backup/restore drills. Those fixture results establish the storage mechanism, not complete-stack recovery. Coordinated native pack installation, browser playback, quality preferences, administration-route isolation, recovery and complete-stack lifecycle tests remain under development. No MOS implementation PR will be proposed until the real workflow has been qualified.

The workflow fixture passed on the HP lab with `ARRCHIVE_WORKFLOW=1` and `ARRCHIVE_INDEXER=1`: a temporary generated-media Torznab source was added through Prowlarr's API and synchronized to Radarr; a Seerr request triggered actual release selection and qBittorrent downloading; Radarr automatically imported the completed file; source and library device/inode/link-count values matched; Jellyfin indexed the imported movie and returned a 65,536-byte HTTP 206 stream. The six services also passed repeated discovery account setup, incorrect-password rejection, read-only player access, reconciliation without duplicates, and generated-credential log checks. The final run exited successfully and removed its test resources.

This test exposed and fixed a real qBittorrent configuration gap: categories created by the manager could have empty save paths, while default manual torrent management ignored category paths. The recipe now fills empty managed category paths, preserves explicit custom paths, and enables category-based saving through supported preferences. The passing automatic workflow verified the movie download remained under `/data/downloads/torrents/movies/` and the import used a hardlink.

The fixture generates its own video and serves it as a private torrent webseed. It uses a real metadata title for matching; its generated test bars are not the named film. A successful byte-range response establishes streaming, not browser decoding. It does not establish a native owner installation, television episode import, arbitrary external indexer compatibility, or complete-stack recovery. See [the lab check instructions](../tests/lab/README.md).

The historical Prowlarr-only results below apply to its original 0.1.0 recipe and MOS 0.24.0, rather than to the new complete-stack recipes.

Observed on 2026-12-04 on the disposable amd64 HP lab, running MOS 0.24.0 at source commit `6ca05f64e134c03a17d5702ade18c99adc75c650`. These results apply to the Prowlarr 0.1.0 package, not the complete planned media pack.

## Passed

- Manifest structure and semantics, external-source permissions, non-impersonation and platform compatibility through MOS's actual validators.
- Immutable upstream image pin and successful lab Docker build.
- `tests/lab/prowlarr.py`: fresh application readiness, secure authentication defaults, valid and invalid sign-in, empty initial indexer list, repeated account provisioning, persistence after restart, password reset with old-password rejection, application running as UID 1000, no published host ports, and absence of generated credentials in container logs or plaintext owner passwords in the app configuration volume.
- Native MOS source resolution against the published feature branch: `external-available`, no package errors, `unverified` trust and namespaced identity `x-991b288f-prowlarr`.
- Native MOS installed snapshot, install job, administrator provisioning and ready address.
- Successful sign-in through the real MOS-managed HTTPS hostname with a newly issued cookie.
- Native MOS restart and uninstall. The experimental installation was removed after testing; the source remains registered against the feature branch.

The scratch tests publish no host ports and remove their own uniquely named container and volume. The native test used MOS's owner-authenticated HTTP API; it did not edit the database or generated runtime files. Test credentials were generated in memory and were not committed.

## Historical Prowlarr-only limitations

At the Prowlarr-only stage, complete-stack installation, shared media storage, cross-container hardlinks, import/playback, stack-level repair, backup/restore, upgrades, arm64 runtime, filesystem failure cases and network/privacy capture had not been established. The full-stack results at the top supersede that historical scope where explicitly stated.

The app's `/ping` health probe does not establish that an indexer or a media-stack integration works. An empty indexer list is intentional, not evidence that downloads work.

## Lab preparation

Penpot, Karakeep and Immich were stopped through MOS to free resources. Their data was retained. No platform code was changed. The test image and the isolated `/home/mos/arrchive-dev` source copy remain on the disposable lab; neither contains an owner password from this test.

For the full installer, resolve [the missing MOS contracts](MOS-CONTRACTS.md) before treating this catalog proof as product readiness.
