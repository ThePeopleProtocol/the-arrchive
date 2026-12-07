# Validation record

## Current single-package prototype

The 2026-12-06 architecture change follows the maintainer's response on MOS PR #377. The active catalog now contains one Arrchive app with seven services: the front page and the six included applications, including its own Jellyfin. Earlier independent-app and cross-app-storage results below are historical and do not establish native installation of this package.

Fresh isolated Linux/Docker runs on the HP lab passed real-image builds, readiness, repeated administrator provisioning, front-page authentication, ordinary-user access with settings changes refused, all three quality presets in both managers, unchanged profile definitions, cross-container file visibility, source/library inode equality, kernel-enforced read-only Jellyfin access, hub restart with session invalidation, and checks for generated passwords/machine keys in the seven service logs.

The generated-movie fixture passed Seerr request, Prowlarr source synchronization, automatic release selection, qBittorrent downloading, Radarr hardlink import, Jellyfin indexing and a 65,536-byte HTTP 206 stream. The generated-television fixture subsequently passed the corresponding Sonarr episode path, plus actual Chromium playback beyond two seconds. Its series retained its original assigned profile after another quality change. The final television run also passed the real front page's public Watch link, administrator sign-in, quality saving, mobile overflow and page-error checks. Both successful workflows removed their own containers, configuration volumes, network and temporary files.

Testing caught and fixed restrictive temporary-folder group permissions in the harness, repeated Seerr login incorrectly resubmitting its already-configured hostname, and an inaccessible quality-control label. The installed Chrome executable failed to launch on this laptop; the final successful browser check used Playwright's bundled Chromium. Movie browser playback was not qualified in this round; its successful check was the API stream. Native MOS installation, routes, update and backup/restore of this new package have not been qualified.

The `additionalMounts` manifest field remains a proposal in [MOS issue #378](https://github.com/rpuls/my-own-suite/issues/378). Minimum version 0.26.0 is provisional, not an accepted or released platform version. An unpublished local implementation and native tests now exist, as described below. Official MOS ignores unknown manifest fields, so overriding that guard would leave required mounts absent. The isolated bind-mount harness is a test fixture, never an installer or a production workaround.

### Native qualification attempt — 2026-12-07

A minimal MOS branch based on upstream staging `c3d8397` implements the optional intra-package mount mapping, independently of the retired cross-app grants and pack coordinator. The lab runs its unpublished 0.26.0 build at `0784245`. All twelve workspace gates passed: 1,697 tests passed, zero failed and five were skipped on Windows. The separate lab release metadata was prepared with MOS's release tool; no branch, tag or release was published.

All thirty previously installed lab apps were removed through MOS. The published Arrchive 0.2.0 candidate passed the external catalog gate and entered the native install job. Testing exposed two defects:

- The non-root hub could not read source files copied from MOS's restrictive snapshot. Arrchive 0.2.1 explicitly makes its image's static code readable. A fresh seven-service isolated regression using mode-0640 build inputs passed repeated account provisioning, authentication, all presets, hardlinks, read-only Jellyfin access, restart/session checks and bounded credential-log checks, then cleaned up its resources.
- After staging an external package, MOS's install job discarded the selected drive because it treated the prepared instance as already installed. A separate local platform fix records the placement and regenerates projections atomically. It also refuses to apply a runtime requiring storage before placement. Its 72 app-service tests and all twelve workspace gates passed.

The fixed, locally committed Arrchive candidate (`f82e936`, package 0.2.1) was staged through MOS's native candidate validator and snapshot service, running as the same user as Suite Manager. The ordinary HTTP install job then started all seven services. Docker inspection verified one identical physical folder mounted read-write into Radarr, Sonarr and qBittorrent and read-only into Jellyfin and the hub. Only the three writers received supplementary group 61000. This establishes native projection and mount enforcement, not a completed installation.

**Blocking result:** on Ubuntu kernel `6.8.0-151-generic`, the lab's loopback NTFS test drive mounted through `ntfs3` with `uid=0,gid=61000,fmask=0113,dmask=0002`, but the app folder remained root:987 with mode 0770. An actual UID-1000/GID-61000 container write-access check failed. A newly created diagnostic directory also retained its creator's group 0 rather than the configured drive group. Native Eject and Use both succeeded but did not change those folder permissions. The account command therefore could not finish preparing the library. Diagnostics created and removed only their own temporary directory.

This exposes a mismatch between the staging writable-drive policy and observed NTFS behavior, beyond the additional-mount mapping. It does not establish that every NTFS disk or kernel behaves identically. No recursive ownership changes, world-writable permission workaround, root application override or custom production mount was applied. A MOS-level filesystem/permission decision is required before continuing native end-to-end qualification.

Native browser setup/playback, update and backup/restore remain unqualified for this single package. The isolated regression is not evidence that native NTFS works. The local fixes and this evidence have not been pushed, and no maintainer response or PR update was sent.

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
