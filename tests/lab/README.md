# Disposable lab checks

Run these checks only on a Linux Docker lab. They create and remove uniquely named test containers and configuration volumes. The full-stack check additionally creates its own sparse 2 GiB NTFS image, loop device, mounts, storage grants and networks. It requires root, `ntfs-3g`/NTFS formatting tools, `losetup`, Node.js 22 or later, and the private MOS checkout with dependencies installed.

Build the real recipes from the repository root:

```sh
for app in radarr sonarr qbittorrent prowlarr seerr; do
  docker build -t "arrchive-dev-$app:0.1.0" ".mos/$app"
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
ARRCHIVE_WORKFLOW=1 ARRCHIVE_INDEXER=1 FIXTURE_BIND_ADDRESS=192.168.30.12
```

Use the lab's own private IPv4 address. The temporary HTTP server serves only the generated fixture and its Torznab responses; it closes when the check finishes. Application administration ports are never published. The request uses public movie metadata, so the applications need their ordinary metadata connectivity. No tracker credentials or external media download is involved.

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
