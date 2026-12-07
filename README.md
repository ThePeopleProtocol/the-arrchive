# The Arrchive

One personal streaming system for [My Own Suite](https://myownsuite.org/), powered by Jellyfin, Seerr, Radarr, Sonarr, Prowlarr and qBittorrent.

Install one MOS app, choose your drive and app sign-in, then use **Watch** for Jellyfin and **Discover & request** for Seerr. Arrchive connects the included services automatically. **Sources** opens Prowlarr to add sources you are authorised to use. Advanced users can open the managers and downloader; ordinary setup should not require them.

## Development status

This branch replaces the earlier six-app pack with one multi-container package under `.mos/arrchive/`. It includes its own Jellyfin and a small front page for navigation, source status and the three request-quality presets. All components belong to one installation, update and removal lifecycle.

**This is a prototype, not a qualified native release.** An unpublished local MOS implementation supports the `additionalMounts` amendment accepted in principle in [MOS issue #378](https://github.com/rpuls/my-own-suite/issues/378). Real installation testing verified the shared mounts but found a blocker in MOS's NTFS folder permissions: the writer services cannot write to the selected lab folder. The maintainer requested `minimumMosVersion: 0.25.0`, alongside writable folders; that support is not released yet. Do not bypass the guard on official MOS. See the [validation record](docs/VALIDATION.md) for the exact limits.

The maintainer recommended this architecture in [the earlier review](https://github.com/rpuls/my-own-suite/pull/377#issuecomment-7462987331). Cross-app storage grants and an app-pack coordinator are no longer required. The old recipes are retained only as test fixtures under `tests/fixtures/legacy-packages/`, outside this branch's catalog.

## Everyday use

- **Watch (Jellyfin):** films, series, playback apps and viewing history.
- **Discover & request (Seerr):** discovery, requests and availability.
- **Sources (Prowlarr):** add and check your authorised search sources once.
- **Quality:** Storage saver (720p), Balanced (1080p), or Blu-ray (1080p) for new requests. Existing titles keep their assigned profiles. New managed profiles have automatic upgrades off; language, HDR, codecs and separate 4K policy are outside these presets.
- **Advanced settings:** Radarr, Sonarr and qBittorrent remain accessible by their own names.

There are no bundled sources, memberships or media. Configuration backups do not include media files on the selected drive.

## Development and testing

Use Node.js 22 or later. Set `MOS_SOURCE_ROOT` to a MOS checkout and run `npm run check`. Its target defaults to `MOS_PLATFORM_VERSION=0.25.0`. This checks package rules against the agreed target version; it does not implement or qualify the storage amendment.

`tests/lab/single_package.cjs` builds the seven service images with MOS-like restrictive source-file permissions and exercises them on a disposable Linux Docker host with one temporary shared folder. It is an isolated package integration test, not a second installer or a production storage workaround. Native exFAT installation, browser settings, generated movie/television workflows and television browser playback have passed; NTFS qualification remains blocked on MOS's permission policy. See [the lab instructions](tests/lab/README.md) and [validation record](docs/VALIDATION.md).

## Future connections

The library layout and media-server API endpoint are explicit and separate from discovery, managers and downloads. This leaves room for a later supported read-only connection to MOS's Jellyfin, Plex or another player. No player selector, plugin framework or cross-app mount workaround is implemented now. The included Jellyfin is the player for this prototype.

The original requested scope is retained in [the project brief](docs/PROJECT-BRIEF.md); this architecture supersedes its earlier independent-app packaging assumption.
