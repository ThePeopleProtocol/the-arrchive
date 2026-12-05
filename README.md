# The Arrchive

A native [My Own Suite (MOS)](https://myownsuite.org/) media stack pack, aiming to make a self-hosted media server easy to install, connect, and maintain.

## Project status

Experimental six-app composition: MOS core Jellyfin plus community Seerr, Sonarr, Radarr, Prowlarr and qBittorrent packages under `.mos/`. The actual MOS-installed pack passes generated movie and television workflows: Seerr request, Prowlarr search, download, automatic hardlink import and browser playback. Reusing an existing core Jellyfin preserves its libraries and watch history, and native same-server configuration recovery passes with a working post-restore workflow. Complete product qualification remains in progress. See [the validation record](docs/VALIDATION.md). This is not yet ready for everyday use.

Native shared storage and coordinated setup are implemented and lab-tested on our private MOS fork, using `.mos/packs.json`. Browser-led installation without a download client and adding BitTorrent afterward both pass; adding the downloader retains the other five app identities. Basic request-quality presets are available; administration-route isolation and advanced language, HDR and 4K preferences remain gaps. The public MOS release does not support this setup yet. See [the findings and required contracts](docs/MOS-CONTRACTS.md). We will not substitute host mounts, a Docker socket, a monolithic bundle or a second installer for those contracts. A MOS PR will follow the real-stack qualification.

The development catalog and six-app pack are published on [`feat/media-catalog`](https://github.com/ThePeopleProtocol/the-arrchive/tree/feat/media-catalog). The catalog supplies five community apps; the pack selects Jellyfin from MOS itself. This setup requires the private MOS 0.25.0 development build and is for disposable-lab evaluation. The repository's default branch does not publish the catalog yet.

## Development

Use Node.js 22 or later. Set `MOS_SOURCE_ROOT` to the private MOS development checkout, then run `npm run check`. This uses MOS's own manifest, external-source, identity, compatibility and pack validators, plus a check for immutable Dockerfile base images. `MOS_PLATFORM_VERSION` defaults to `0.25.0` and can be overridden.

The upstream MOS checkout in this laptop's `Documents/GitHub` is older than the lab; do not use it as the platform reference without updating it. The lab baseline is MOS source commit `6ca05f64e134c03a17d5702ade18c99adc75c650`.

Real-container, native workflow and credential-leak checks are described in [the disposable lab instructions](tests/lab/README.md). Their scope and cleanup differ: isolated checks create their own apps, while native checks use the installed pack and remove only tracked generated fixtures.

## Core stack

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

## How the group fits together

The MOS pack coordinates installation and maintenance. It does not need another always-running control application. Once configured, the apps communicate directly through their declared connections.

| Role | App or resource |
| --- | --- |
| Set up the group, approve access, manage app updates and recovery | MOS / Suite Manager |
| Find films and series, make requests, see availability | Seerr |
| Watch media and manage playback accounts | Jellyfin |
| Configure search sources once and synchronize them to the managers | Prowlarr |
| Choose releases, manage movie/series libraries and import downloads | Radarr / Sonarr |
| Download and seed | qBittorrent |
| Keep downloads and libraries accessible with explicit file permissions | MOS-managed shared storage |

Seerr and Jellyfin are the two everyday entry points. Prowlarr is the search-source hub. Shared storage is the file hub; it is not an extra app. Radarr currently publishes the workspace capability, but MOS preserves that resource and its grants independently of Radarr's installation lifetime. Radarr does not orchestrate the other apps.

The pack references MOS's core Jellyfin package directly. The private fork adds the media-server export and optional read-only shared-library connection, and resolves `catalog: "mos"` references from its own core package source. Tests preserve existing Jellyfin accounts, library identities, original paths, preferences and viewing history. The old experimental community Jellyfin recipe has been retired after the native transition passed. An existing installation of that separate app is never silently replaced or deleted; the disposable lab's duplicate was explicitly uninstalled through MOS.

Choose **Storage saver (720p)**, **Balanced (1080p)** or **Blu-ray (1080p)** for new requests in the pack setup. MOS reviews the changed setting before applying it to the existing apps; no app password is required again. Existing titles keep their assigned profiles. New managed profiles have automatic upgrades off. These presets do not configure language, HDR, codecs or separate 4K routing.

## Full scope

The full requested product scope is preserved in [the project brief](docs/PROJECT-BRIEF.md). Passing the current core proof does not complete every product requirement.
