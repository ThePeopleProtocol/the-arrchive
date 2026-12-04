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
