# Disposable lab checks

Use your own disposable target. Keep connection settings in the local
environment and screenshots, logs and other private artifacts in an ignored
directory such as `.lab/`. Record test conditions and results without
publishing network addresses, machine paths, installation IDs or credentials.

## Current single-package prototype

Run `npm run check` with `MOS_SOURCE_ROOT` and `MOS_PLATFORM_VERSION` set
for the intended MOS checkout. The offline app-agent gate uses projected
synthetic configuration and reports runtime acceptance separately from the
catalog and unit checks. On the recorded MOS 0.25.0 revision, the eight-service
0.4.3 reference passes and the nine-service 0.5.0 development package fails.

`single_package.cjs` requires a disposable Linux Docker host and root. Set `ARRCHIVE_SOURCE_ROOT` to this repository and run `node tests/lab/single_package.cjs`. It builds the service images declared in the manifest (currently nine), creates uniquely named containers/config volumes and one temporary shared media folder, verifies account setup and repetition, gateway authentication, all three quality presets, shared visibility, hardlinks, read-only Jellyfin access, hub restart and bounded credential-log checks. Cleanup removes only its own tracked containers, volumes, network and temporary files. Images remain cached for subsequent runs.

Set `ARRCHIVE_WORKFLOW=1 ARRCHIVE_INDEXER=1 FIXTURE_BIND_ADDRESS=<lab-private-ip>` to add the generated-video request/search/download/import/indexing/byte-range workflow. The fixture uses a real title only for metadata matching; it serves its own generated video rather than the named film. It needs ordinary metadata connectivity and temporarily serves its fixture on the lab's private network. It does not publish the applications' administration ports.

For archive qualification, add `ARRCHIVE_ARCHIVE=zip` or `rar`, optionally
`ARRCHIVE_MEDIA=tv`, and `ARRCHIVE_QUALITY=saver`, `balanced` or `bluray`.
`ARRCHIVE_UNPACKERR_FAST=1` shortens only the isolated fixture's extraction and
cleanup delays; production retains its normal delays. The test verifies the
original archive and imported video's hashes and cleanup after extractor restart.
Single-file RAR television currently exposes a Sonarr import failure; see the
validation record. The harness writes `ARCHIVE_FIXTURE_DIAGNOSTICS` before
teardown when archive import succeeds or times out. It reports paths relative
to the fixture category, the matching torrent and queue states, extraction
status and fixture-file timestamps.

For the eight-service reference, leave `ARRCHIVE_ARCHIVE` unset. Run movies and
TV with each of `saver`, `balanced` and `bluray`. Keep `ARRCHIVE_INDEXER=1`
for qualification and leave `ARRCHIVE_WORKFLOW_ONLY` unset for at least one
complete authentication cycle.

Docker Desktop can run the controller inside a disposable Linux container with
Node 22, Python 3, Docker CLI/buildx and standard Linux utilities. Mount this
repository read-only, the local Docker socket, and a uniquely named daemon-host
temporary directory at the same absolute path inside the controller. Set
`TMPDIR` to that directory and `ARRCHIVE_HARNESS_CONTAINER` to the controller's
name (`project-local-harness-` followed by lowercase letters, digits or hyphens).
The harness joins its own fixture network for direct API access and uses temporary
helpers to set volume ownership. Select `--context desktop-linux` explicitly for
host Docker commands. This grants the controller local Docker access; run only
trusted test code. It does not require a MOS server or qualify native installation.

This is not a native MOS installation check. MOS staging implements the intra-app `additionalMounts` contract for MOS 0.25.0, including ownerless drive mounts and writer services running as UID/GID 61000. The isolated harness uses that writer identity and configuration-volume ownership too. Separate native physical-NTFS qualification is recorded in the validation record; earlier exFAT results used the preceding implementation. Do not bypass the guard on MOS builds lacking this amendment or use the harness as an installer.

`native_candidate.cjs` stages a locally committed package for development on the disposable MOS lab without publishing it. Run it as the Suite Manager service user (the owner of `/var/lib/mos/suite-manager`), with `MOS_SOURCE_ROOT` and `ARRCHIVE_SOURCE_ROOT` set explicitly. It uses MOS's external-candidate validation, confined candidate directory and immutable snapshot service. The ordinary MOS install job must then receive the selected drive and account password. This harness replaces the network-download step for an unpublished commit; it is not a production importer, and the recorded revision may not exist on GitHub yet. It refuses a dirty package or an existing installed instance.

For SSH-driven browser checks, set `MOS_SOURCE_ROOT` to the local MOS checkout.
Set `MOS_LAB_ADDRESS`, `MOS_LAB_SSH_USER`, `MOS_LAB_SSH_KEY`, and
`MOS_LAB_KNOWN_HOSTS` for your disposable SSH target. Stage this repository
on that target and set `MOS_LAB_SOURCE_ROOT` to its absolute Linux path.
`MOS_LAB_SSH` optionally selects an SSH executable. The default is `ssh` on
your PATH. The remote account must be able to run the test commands with sudo.

`single_package_browser.cjs` runs the isolated workflow over SSH and adds
Chromium checks for the front page, quality saving, mobile overflow and
imported-video playback. Use the target's private IPv4 address. The generated
app password is sent on stdin. The fixture briefly serves test proxies on the
target's private network and cleans them up afterward.

`oidc_browser.cjs` tests owner sign-in and Jellyfin OIDC on a disposable native
installation. Set `MOS_SOURCE_ROOT`, `LAB_SUITE_URL`, `LAB_PROJECT_URL`,
`LAB_OWNER_EMAIL`, `LAB_OWNER_PASSWORD`, and `ARRCHIVE_NATIVE_SINGLE_PACKAGE`
to the test values. Supply the generated Arrchive account password as a JSON
object with a `password` field on stdin.

Both native browser harnesses use normal DNS by default. To map fixture hosts
to a test IPv4 address, set `MOS_LAB_DNS_SUFFIX` to their common DNS suffix and
`MOS_LAB_ADDRESS` to that address. Use valid HTTPS certificates for the fixture
hostnames.

For an already installed single package, `native_workflow.cjs` accepts `ARRCHIVE_NATIVE_SINGLE_PACKAGE=<namespaced-id>` instead of the legacy package map. It verifies each service against the installed package digest and uses its machine keys in memory. Keep `MOS_SOURCE_ROOT`, `FIXTURE_BIND_ADDRESS` and `ARRCHIVE_INDEXER=1` explicit. The native filesystem is inspected: exFAT requires an imported copy with a different inode and identical SHA-256 contents; other filesystems retain the hardlink requirement. This tests the manager's ordinary copy fallback without changing its configuration. `ARRCHIVE_BROWSER=0` explicitly runs the API stream check without claiming browser playback; otherwise the browser-result handshake remains required. `ARRCHIVE_MEDIA=tv` selects the television fixture. Cleanup removes only the tracked generated-media artifacts, leaving the installation intact.

`native_credentials.py` also accepts `{"password":"<generated-test-password>","singlePackage":"<namespaced-id>"}` on stdin to scan all installed services, their configuration volumes, installed snapshots and Suite Manager state. It discovers the gateway when present. It checks the generated password against environments, logs and state, and machine keys against logs. Only counts and pass/fail facts are printed; media and encrypted backup contents remain outside the scan.

`shared_session_browser.cjs` verifies the native HTTPS routes, administrator
and viewer access, session revocation, and recovery after restarting the
authentication service. Set the SSH variables above plus `LAB_PROJECT_URL` and
`ARRCHIVE_NATIVE_SINGLE_PACKAGE`. The staged checkout supplies the identity
and credential-scan helpers. The harness creates and cleans up its own test
users and tags.

`native_storage.cjs` checks an installed single package's actual Docker mounts and native filesystem. Run it as root with `ARRCHIVE_NATIVE_SINGLE_PACKAGE=<namespaced-id>`. It verifies UID/GID 61000 for all writers and their configuration-volume roots, one shared folder across the five media consumers, cross-service reads, hardlinks where supported (copies on exFAT/FAT32), moves, timestamp/mode operations, and read-only rejection in Jellyfin and the hub. Its files live in a uniquely named temporary directory inside the app's media folder and are removed in `finally`; it does not change mounts, drive ownership or app configuration.

`native_update.cjs` prepares an unpublished, locally committed update through MOS's native candidate gate and update transaction. Run it as the Suite Manager service user with explicit `MOS_SOURCE_ROOT`, `ARRCHIVE_SOURCE_ROOT` and `ARRCHIVE_NATIVE_SINGLE_PACKAGE`. The original source must be registered and active; source-removal restrictions are not bypassed. It verifies the instance, configuration/secret fingerprint and media placement after updating. Take and validate a native lab backup first.

Set `ARRCHIVE_BROWSER_REQUEST=1` on `native_workflow.cjs` to request media through Seerr's owner page instead of its machine-key API. `REQUEST_READY` supplies the fixture identity and scratch directory; the browser must sign in and submit that exact request. The harness observes the resulting real request and stops on a `request-browser-failed` marker. Browser playback still uses the separate `BROWSER_READY` handshake. Television cleanup tracks and checks the parent series as well as the episode; fixtures refuse to overwrite existing media.

`restore_root.cjs` tests a MOS checkout's real Restic directory restoration on the disposable Linux lab. It creates its own small repository and non-root-owned source, verifies root ownership, setgid mode, extended attribute and timestamp, and tests writing as that owner after restoration. It removes its own repository and temporary directories.

## Historical independent-app checks

The following instructions concern the retired six-app prototype. Its source recipes and pack definition now live under `tests/fixtures/legacy-packages/`, outside the active catalog. They establish earlier evidence, not current single-package qualification.

Run these checks only on a Linux Docker lab. They create and remove uniquely named test containers and configuration volumes. The full-stack check additionally creates its own sparse 2 GiB NTFS image, loop device, mounts, storage grants and networks. It requires root, `ntfs-3g`/NTFS formatting tools, `losetup`, Node.js 22 or later, and the private MOS checkout with dependencies installed.

Build the real recipes from the repository root:

```sh
for app in radarr sonarr qbittorrent prowlarr seerr; do
  docker build -t "arrchive-dev-$app:0.1.0" "tests/fixtures/legacy-packages/$app"
done
docker build -t arrchive-dev-jellyfin:0.1.0 "$MOS_SOURCE_ROOT/apps/jellyfin"
python3 tests/lab/package_bootstrap.py
```

The image tags above are local test names. The recipes pin their upstream images independently; these tags do not establish package versions or published releases. Jellyfin is built from the private MOS core package, rather than a second community recipe. Set `MOS_SOURCE_ROOT` to that checkout before building.

Run the API integration check against native MOS adapters:

```sh
sudo env MOS_SOURCE_ROOT=/path/to/private/mos \
  ARRCHIVE_SOURCE_ROOT="$PWD" \
  node tests/lab/stack_integration.cjs
```

To exercise a request through a local generated-media source, add these environment values to that command:

```sh
ARRCHIVE_WORKFLOW=1 ARRCHIVE_INDEXER=1 FIXTURE_BIND_ADDRESS="$LAB_PRIVATE_IPV4"
```

Set `LAB_PRIVATE_IPV4` locally to the test host's private IPv4 address. The temporary HTTP server serves the generated fixture and its Torznab responses and closes when the check finishes. Application administration ports are never published. The request uses public movie metadata, so the applications need their ordinary metadata connectivity.

With `ARRCHIVE_INDEXER=1`, Prowlarr synchronizes the temporary source to Radarr, and a Seerr request triggers actual release selection and qBittorrent downloading. Without that flag, the fixture adds its torrent explicitly through qBittorrent's API. Both modes check automatic Radarr import, source/library inode equality, read-only media-player access, Jellyfin indexing and a byte-range stream. The generated blue video uses a real title only for metadata matching; it is not the named film.

Credentials are generated in memory. Assertions check that they do not occur in the six services' logs. Account commands receive passwords through stdin. Cleanup is limited to this run's tracked resources. A forcibly terminated process may require removal of its `arrchive-real-stack-*` scratch resources after checking their identities.

These are API integration checks, not substitutes for the native MOS owner installation, browser playback, complete-stack update, reboot or recovery acceptance flows. Recorded results and remaining qualification gaps belong in [the validation record](../../docs/VALIDATION.md).

## Installed native pack

`native_workflow.cjs` runs the generated-video workflow against an already-installed native pack. Run it as root on the disposable lab with `MOS_SOURCE_ROOT`, `FIXTURE_BIND_ADDRESS`, `ARRCHIVE_INDEXER=1` and `ARRCHIVE_NATIVE_PACKAGES` set. The last value is a JSON object mapping `radarr`, `sonarr`, `qbittorrent`, `jellyfin`, `prowlarr` and `seerr` to their actual MOS package IDs. The check verifies each running package digest against its installed snapshot, obtains machine keys only in memory, and refuses to replace an existing movie, request, media record or torrent with the fixture identity.

When it prints `BROWSER_READY`, open the returned item ID through Jellyfin's normal web interface and verify that playback advances. Only after that succeeds, create `browser-passed` inside the returned scratch directory on the lab. The check waits up to five minutes for this browser result, then removes its tracked source, request, media record, movie, torrent, player cache file and scratch directory. A missing browser result fails the check and still runs cleanup. It does not reinstall apps, replace their volumes or change native grants and networks. If cleanup fails, the scratch directory and its non-secret artifact journal remain for inspection.

Set `ARRCHIVE_MEDIA=tv` to exercise a season request and Sonarr episode import instead of a movie. This uses generated video named as the first episode of Cosmos (2014), solely for metadata matching; it is not that programme. The metadata mapping is checked through Sonarr's lookup API and [TheTVDB's series record](https://thetvdb.com/series/cosmos-a-spacetime-odyssey). Both modes require hardlinked imports into their own movie/television download category, and refresh the player index during cleanup before clearing Seerr's fixture media record.

`native_credentials.py` checks the six running apps' environments, logs, configuration volumes, native installed snapshots and Suite Manager state for a generated test password; it also checks the app logs for their machine keys. Pass a JSON object with `password` and the six native `packages` as strings through stdin only. Use a disposable generated test credential, never a personal password. The check prints counts and pass/fail facts, never credential values or file contents. It does not scan media folders, encrypted backup contents or unrelated apps.

## Request preference checks

Run `request_preferences.py` as root on the disposable lab with the same `ARRCHIVE_NATIVE_PACKAGES` mapping. It uses only supported application APIs and keeps machine keys in memory. Start with no configured Radarr search sources and no movie or Seerr media record for fixture TMDB ID 10378.

Run `start` and retain the returned root-owned journal path. Change the pack's quality choice through the normal MOS review screen, then run `verify <journal> saver`, `verify <journal> bluray` or `verify <journal> balanced`. The check waits up to 60 seconds for package reconciliation, verifies both request defaults and all three profiles' allowed qualities, and requires every existing profile and the tracked movie's assignment to remain unchanged. `refresh <journal>` may extend the baseline after a recipe update, while still requiring every previously recorded profile to remain unchanged.

Finish with `cleanup <journal>`. The fixture is metadata-only and unmonitored; cleanup refuses a downloaded or different movie, removes only its tracked movie/request/media records, and deletes its journal. Restore the desired pack preference separately through MOS.

## Setup interface checks

Run `node tests/lab/pack_setup_ui.cjs` on a computer with Chrome and the MOS checkout's Playwright dependency. Set `MOS_SOURCE_ROOT`, `MOS_LAB_URL`, `LAB_OWNER_EMAIL` and `LAB_OWNER_PASSWORD` in the process environment. The check opens the installed pack's source-scoped card and existing app-detail drawer, checks the shared dropdown, absence of a download-method choice, consent invalidation and mobile overflow. It then simulates fresh-account API responses only inside the browser to check that password and other settings remain together. This does not qualify a fresh installation. Installation requests are blocked, no passwords enter prepare requests, and no server app configuration is changed. `MOS_UI_SCREENSHOT` optionally saves the mobile view; do not commit lab screenshots or credentials.

`auth_cycle.cjs` runs inside the isolated single-package harness. It rotates only
its generated administrator password, checks independent browser sessions,
qBittorrent logout, old-password/token rejection, paired-device revocation,
viewer disabling, official Quick Connect approval and partial-reset failure with
retry. It explicitly reproduces Seerr's retained-session limitation; that line
is not a passed security requirement. It scans generated passwords, machine keys,
browser cookies, Quick Connect secrets and test access tokens in service logs.
The native browser harness also pairs a generated viewer and changes only that
temporary viewer's password; the lab owner's chosen password stays untouched.
