# Sonarr completed-download import of a single-file archive

## Reproduction

Use the isolated Arrchive 0.5.0 Docker fixture on a disposable Linux engine.
The [controller instructions](../tests/lab/README.md#current-single-package-prototype)
cover the network and temporary mounts. The package pins the [Sonarr image](../.mos/arrchive/Dockerfile.sonarr)
and [Unpackerr 1.1.1 image](../.mos/arrchive/Dockerfile.unpackerr). The qBittorrent
client uses its Subfolder layout. Only generated video is served by the fixture.

```sh
export ARRCHIVE_WORKFLOW=1 ARRCHIVE_INDEXER=1 ARRCHIVE_UNPACKERR_FAST=1
ARRCHIVE_MEDIA=tv ARRCHIVE_QUALITY=saver ARRCHIVE_ARCHIVE=rar node tests/lab/single_package.cjs
```

The fixture serves one automatically selected torrent with one RAR file. That
RAR contains a generated MP4 named for one episode. qBittorrent downloads and
seeds the archive inside a release subfolder. Unpackerr extracts the video
beside the archive in the subfolder shared with Sonarr. The expected result is
for Sonarr's completed-download handler to import the MP4 automatically and
leave the torrent seeding.

On Sonarr 4.0.20.3014 the queue retains the RAR as the completed-download output
path. Sonarr rejects that extension and the episode has no imported file.
The fixture waits up to 240 seconds after qBittorrent completes the download,
then emits `ARCHIVE_FIXTURE_DIAGNOSTICS` before cleanup. Download and extraction
are the last completed stages. To compare plain TV, run the same fixture with
`ARRCHIVE_ARCHIVE` unset. To compare the archive format, change only that
variable to `zip`.

The instrumented December 18 run used qBittorrent 5.3.1 (Web API 2.16.2).
The following paths are relative to the fixture's TV download category, with
`release` standing for the generated episode's filename stem.

| Observation | Value |
| --- | --- |
| qBittorrent `save_path` | `.` |
| qBittorrent `root_path` | `release` |
| qBittorrent `content_path` | `release/release.rar` |
| Files in torrent | One RAR |
| Files visible from Sonarr | `release/release.rar` and `release/release.mp4` |
| Unpackerr state | `extracted` at 12:40:33.869 UTC |
| Sonarr queue output path | `release/release.rar` |
| Sonarr queue state | `completed`, `importPending`, `warning` |
| Sonarr import rejection | Unsupported extension |

The fixture timed out at automatic import and successfully removed its own
containers, volumes, network and temporary files.

The TV ZIP comparison also reached `extracted`. Sonarr kept
`release/release.zip` as its output path and reported the same unsupported
extension warning. The same Storage Saver TV fixture with plain generated
video passed automatic Sonarr import and Jellyfin byte-range streaming.

## Upstream behavior

qBittorrent reports the file in `content_path` for one-file torrents and the
containing subfolder separately in `root_path`. Sonarr 4.0.20.3014 takes
`content_path` for modern qBittorrent API versions. Its completed-download
importer processes that exact file and rejects extensions outside its video
allowlist. Radarr 7.0.3.10918 already prefers a nonempty `root_path` distinct
from the save path when the qBittorrent API is 2.11.2 or newer. This accounts
for Radarr's ability to import the extracted video with the same layout.
[qBittorrent path implementation](https://github.com/qbittorrent/qBittorrent/blob/release-5.3.1/src/base/bittorrent/torrentimpl.cpp#L537)
[Sonarr 4 download client](https://github.com/Sonarr/Sonarr/blob/v4.0.20.3014/src/NzbDrone.Core/Download/Clients/QBittorrent/QBittorrent.cs#L284)
[Sonarr 4 importer](https://github.com/Sonarr/Sonarr/blob/v4.0.20.3014/src/NzbDrone.Core/MediaFiles/DownloadedEpisodesImportService.cs#L224)
[Radarr 7 download client](https://github.com/Radarr/Radarr/blob/v7.0.3.10918/src/NzbDrone.Core/Download/Clients/QBittorrent/QBittorrent.cs)

Sonarr merged the corresponding change in #9211 and included it in 5.0.0.2838.
The latest stable Sonarr release checked on December 18, 2026 was 4.0.20.3014.
Arrchive retains that stable pin. A future stable Sonarr pin carrying the fix
needs the same generated RAR regression with normal extractor timing and the
full archive qualification matrix. [Sonarr fix](https://github.com/Sonarr/Sonarr/pull/9211)
[First release containing the fix](https://github.com/Sonarr/Sonarr/releases/tag/v5.0.0.2838)
[Sonarr stable release](https://github.com/Sonarr/Sonarr/releases/latest)
