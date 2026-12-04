# Validation record

## Full-stack work in progress

## Core Jellyfin reuse

The current pack references `catalog: "mos", package: "jellyfin"`. The private MOS fork resolves that package from its own core source, never from bytes supplied by this catalog. Its Jellyfin 0.1.6 candidate retains the original private folders and configuration volumes and adds an optional read-only shared-library interface. An isolated real-image test preserved library IDs, private paths, user preferences and an actual watched-state marker after the shared paths were attached. Repeated setup created no duplicate libraries; writes to shared media were denied and credentials were absent from the log.

The canonical native browser run `20261204-184600-owner-app-jellyfin-password-jellyfin-net` passed sign-in, library discovery, generated-film playback, password replacement with old-password rejection, and the outbound check. Its capture found only the already-declared Jellyfin, TheMovieDb, OMDb and Google receivers for Jellyfin. The generated-media six-service workflow also passed all seventeen checks using this core recipe. The native pack's transition from its earlier experimental player is being qualified separately; these results do not yet establish that transition or complete-stack recovery.

## Earlier six-community-package prototype

The catalog now contains Sonarr 4.0.20.3014, Radarr 7.0.3.10918, qBittorrent 5.3.1, Seerr 3.5.2, a separately identified Arrchive Jellyfin package, and Prowlarr. Every primary image is pinned to a digest resolved on 2026-12-04. Manifests pass the private MOS fork's structural, semantic and constrained-external-source validators.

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
