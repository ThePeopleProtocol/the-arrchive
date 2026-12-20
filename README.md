# The Arrchive

One personal streaming system for [My Own Suite](https://myownsuite.org/), powered by Jellyfin, Seerr, Radarr, Sonarr, Prowlarr and qBittorrent.

Install one MOS app, choose your drive and app sign-in, then open **Watch** to enter Jellyfin. Use **Discover** inside Jellyfin Web to browse and request movies and series. Arrchive connects the included services automatically. **Sources** opens Prowlarr to add sources you are authorised to use.

## Development status

The development package under `.mos/arrchive/` includes Jellyfin and a front page for navigation, source readiness, TV connection details, Quick Connect approval and the three request-quality presets. All components belong to one installation, update and removal lifecycle.

Use the [eight-service 0.4.7 preview](https://github.com/ThePeopleProtocol/the-arrchive/tree/v0.4.7) for the HP lab's evaluated MOS runtime. The nine-service 0.5.0 package on `main` adds experimental Unpackerr and exceeds that runtime's eight-service limit. See the [validation record](docs/VALIDATION.md#native-candidate-and-single-file-archives-2026-12-18).

**This is a prototype, not a public release.** MOS staging implements `additionalMounts` and ownerless writable storage for the unreleased MOS 0.25.0, following [MOS issue #378](https://github.com/rpuls/my-own-suite/issues/378). A local build combining that upstream code with three independent MOS fixes passed native installation, physical-NTFS hardlinks, movie and television browser workflows, drive eject/reopen, reboot and recovery on the HP lab. The package requires `minimumMosVersion: 0.25.0`; do not bypass that guard on older MOS builds. See the [validation record](docs/VALIDATION.md) for exact versions, fixes and limits.

The maintainer recommended this architecture in [the earlier review](https://github.com/rpuls/my-own-suite/pull/377#issuecomment-7462987331). Cross-app storage grants and an app-pack coordinator are no longer required. The old recipes are retained only as test fixtures under `tests/fixtures/legacy-packages/`, outside this branch's catalog.

## Everyday use

- **Watch (Jellyfin):** films, series, playback apps and viewing history.
- **Discover & request (Seerr):** discovery, requests and availability.
- **Sources (Prowlarr):** add and check your authorised search sources once.
- **Quality:** Storage saver (720p), Balanced (1080p), or Blu-ray (1080p) for new requests. Existing titles keep their assigned profiles. New managed profiles have automatic upgrades off; language, HDR, codecs and separate 4K policy are outside these presets.
- **Advanced settings:** Radarr, Sonarr and qBittorrent remain accessible by their own names.

There are no bundled sources, memberships or media. Configuration backups do not include media files on the selected drive.

Sign in to the project once to open Prowlarr, Radarr, Sonarr and qBittorrent. They share that session at `/sources/`, `/movies/`, `/series/` and `/downloads/`; bookmarked standalone addresses redirect there. Their original interfaces remain intact. The experimental OIDC build can use MOS owner sign-in for the project and Jellyfin after explicit opt-in in MOS. Password access remains available. Seerr retains its separate sign-in.

## Trying a prepared lab installation

1. Choose **Sign in with My Own Suite** when enabled in MOS. Password access remains under **Sign in with email and password**. Use the app settings in MOS to choose a new app password.
2. **Watch** continues to Jellyfin through OIDC for the MOS owner. A fresh installation starts with an empty library.
3. Keep **Balanced (1080p)** or choose another request-quality preset on the front page.
4. Open **Manage sources in Prowlarr** to add your own source; the project session opens it directly. No provider or credentials are selected for you.
5. Open **Discover** in Jellyfin Web to request a movie or series, then watch it in Jellyfin once available.

The HP lab uses a physical USB drive for media and its configuration backups. Use the tagged preview when adding the package source to a compatible MOS test server.

## Development and testing

The [Jellyfin-first UX design brief](docs/HANDOFF-JELLYFIN-FIRST-UX.md) covers the proposed sign-in, onboarding and settings experience.

Run `npm run preview` for the local UI mockup at `http://127.0.0.1:4173/`. It serves the package's current web files with simulated source-check outcomes. It does not start the media services, authenticate against MOS, contact trackers or change the lab. Choose a demo outcome, expand a source group, then click Add to see progress and results. Refresh to see web-file edits.

Use Node.js 22 or later. Set `MOS_SOURCE_ROOT` to the intended MOS checkout and `MOS_PLATFORM_VERSION` to its version. Run `npm run check` for the catalog, unit and app-agent runtime checks. `npm run check:runtime` runs the offline runtime gate on its own. On the recorded MOS checkout the development package fails that gate. Native installation is verified separately.

`tests/lab/single_package.cjs` builds the service images declared in the manifest and exercises them on a disposable Linux Docker host with one temporary shared folder. Native checks separately verify installed mounts, browser playback, lifecycle and shared-session access control. Current upstream-storage results concern physical NTFS. Earlier exFAT results used the preceding implementation. See the [lab instructions](tests/lab/README.md) and [validation record](docs/VALIDATION.md).

## Future connections

The library layout and media-server API endpoint are explicit and separate from discovery, managers and downloads. This leaves room for a later supported read-only connection to MOS's Jellyfin, Plex or another player. No player selector, plugin framework or cross-app mount workaround is implemented now. The included Jellyfin is the player for this prototype.

The original requested scope is retained in [the project brief](docs/PROJECT-BRIEF.md); this architecture supersedes its earlier independent-app packaging assumption.

The project session also opens qBittorrent alongside Prowlarr, Radarr and Sonarr.
Jellyfin has its own player session even when opened through OIDC; Seerr currently keeps an existing
session after a password change in MOS. The [package reference](.mos/arrchive/README.md#authentication-lifecycle-and-remaining-integrations)
explains the tested lifecycle, supported integration boundaries and source-setup
curation decision. Watch and Discover tiles identify their upstream services
with locally served, attributed logos.
