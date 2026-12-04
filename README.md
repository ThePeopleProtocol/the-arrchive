# The Arrchive

A native [My Own Suite (MOS)](https://myownsuite.org/) media stack pack, aiming to make a self-hosted media server easy to install, connect, and maintain.

## Project status

Experimental external catalog under `.mos/`, with six independent packages: Jellyfin (Arrchive), Seerr, Sonarr, Radarr, Prowlarr and qBittorrent. All six images build and pass actual account and API integration checks on the HP lab. A generated-video fixture has passed download, automatic hardlink import and Jellyfin byte-range streaming. Native owner installation and complete product qualification remain in progress. See [the validation record](docs/VALIDATION.md). This is not yet ready for everyday use.

Native shared storage is implemented and lab-tested on our private MOS fork. A coordinated installation prototype is deployed there against these real packages, using `.mos/packs.json`; its owner flow is not yet qualified. The public MOS release does not support this setup yet. See [the findings and required contracts](docs/MOS-CONTRACTS.md). We will not substitute host mounts, a Docker socket, a monolithic bundle or a second installer for those contracts. A MOS PR will follow a working real-stack proof.

The development branch is `feat/media-catalog`. The latest six-app work is local pending approval to publish that catalog branch; the public branch still contains the earlier Prowlarr milestone. This setup requires the private MOS 0.25.0 development build and is for disposable-lab evaluation. The repository's default branch does not publish the catalog yet.

## Development

Use Node.js 22 or later. Set `MOS_SOURCE_ROOT` to the private MOS development checkout, then run `npm run check`. This uses MOS's own manifest, external-source, identity, compatibility and pack validators, plus a check for immutable Dockerfile base images. `MOS_PLATFORM_VERSION` defaults to `0.25.0` and can be overridden.

The upstream MOS checkout in this laptop's `Documents/GitHub` is older than the lab; do not use it as the platform reference without updating it. The lab baseline is MOS source commit `6ca05f64e134c03a17d5702ade18c99adc75c650`.

On a disposable Linux Docker host, build `.mos/prowlarr` as `arrchive-prowlarr:dev`, then run `python3 tests/lab/prowlarr.py`. It creates a uniquely named test container and volume, publishes no host ports, and removes only those test resources afterwards. The password and API key are generated in memory. This test is destructive only to the data it creates.

## Planned core stack

- Jellyfin for media playback.
- Seerr for discovery and requests.
- Sonarr and Radarr for television and movie management.
- Prowlarr for indexer management.
- qBittorrent for downloads from user-configured, authorised sources.

## Design goals

- Independently manageable MOS applications with coordinated onboarding.
- Automatic integrations without manually copying internal API keys.
- Shared storage with verified permissions and hardlink support where available.
- Secure defaults, useful health checks, and recoverable configuration.
- Updates and pack removal that preserve existing media.

## First implementation milestone

Resolve the native MOS contracts described in the findings, then build and test the smallest complete stack using legally distributable media fixtures. The full requested scope is preserved in [the project brief](docs/PROJECT-BRIEF.md).
