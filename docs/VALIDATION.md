# Validation record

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

## Not established

No complete-stack installation, shared media storage, cross-container hardlinks, import/playback fixture, stack-level repair, backup/restore drill, application upgrade transaction, arm64 runtime, filesystem failure cases or network/privacy capture has passed yet. Sonarr, Radarr, Seerr and qBittorrent packages are not implemented. Jellyfin's existing MOS package was inspected but not installed in this work.

The app's `/ping` health probe does not establish that an indexer or a media-stack integration works. An empty indexer list is intentional, not evidence that downloads work.

## Lab preparation

Penpot, Karakeep and Immich were stopped through MOS to free resources. Their data was retained. No platform code was changed. The test image and the isolated `/home/mos/arrchive-dev` source copy remain on the disposable lab; neither contains an owner password from this test.

For the full installer, resolve [the missing MOS contracts](MOS-CONTRACTS.md) before treating this catalog proof as product readiness.
