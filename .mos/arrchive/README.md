# Arrchive package technical reference

Seven services run on one MOS package network: `arrchive` (8088), `jellyfin` (8096), `seerr` (5055), `radarr` (7878), `sonarr` (8989), `prowlarr` (9696) and `qbittorrent` (8080). Each has a package-owned digest-pinned Dockerfile. The front page reuses the already pinned Node runtime from the Seerr image; it does not start a second Seerr server.

The primary route opens the front page. Suffix routes `-watch`, `-requests`, `-sources`, `-movies`, `-series` and `-downloads` map to the respective service. Public URLs derive from the primary route's host label, retaining MOS's external-source namespace. No host administration ports are declared.

## Storage and compatibility

The proposed `Media` folder is mounted at `/data` in Radarr, Sonarr and qBittorrent with write access, and in Jellyfin and the front page with read-only access. Downloads use `/data/downloads/torrents/{movies,tv}`; libraries use `/data/media/{movies,tv}`. The single filesystem permits hardlink imports. Service configuration and Jellyfin cache use separate named volumes; media files are not configuration volumes.

`additionalMounts` was accepted in principle in MOS issue #378 and targets the unreleased MOS 0.25.0 alongside writable folders. The minimum-version guard blocks earlier MOS installations. No platform implementation or fallback host mount is shipped. The lab harness mounts only its own temporary directory to test the package independently of that proposal. The front-page health endpoint also refuses readiness if its media mount is absent.

## Accounts and keys

MOS supplies one administrator input through the package's `account` command on stdin. The command provisions Jellyfin first, verifies the administrator, then prepares the other accounts and API integrations. Repeating it updates the same administrator accounts. No owner password is placed in an environment variable, command argument, package setting or file. The public front page links directly to Watch and Discover without an extra settings sign-in. Settings authenticate through Jellyfin; its sessions are memory-only cookies and expire after twelve hours or a process restart. Ordinary Jellyfin users can open Watch and Discover; quality, source-management links and advanced controls are shown only to administrators, and the settings API independently enforces that role.

MOS generates separate keys for Radarr, Sonarr, Prowlarr, Seerr and qBittorrent. The first four use 16-byte hexadecimal keys; qBittorrent uses 21-byte base64url material. They are projected only into services that require them. Jellyfin issues its own machine key, retained in the private `arrchive-config` volume with mode 0600. These machine credentials are included in configuration backups through the normal volume/secret paths.

`arrchive-settings.json` holds the non-secret quality choice. The front page applies it through Seerr's supported APIs to both manager defaults; if application fails it tries to restore the previous defaults. Manager profile definitions are seeded once and existing definitions are preserved. No additional quality-profile service runs.

## Readiness and operation

`/health` checks the media mount and all six component endpoints before MOS invokes the account command. This startup check does not claim that a search source is configured or healthy. After setup, the authenticated `/api/status` reports service reachability and configured source count. Source credentials and availability remain managed in Prowlarr.

All component administration routes require their application sign-in and follow MOS's existing suite exposure. There is no separate per-route network-isolation feature. Startup and retry errors use bounded messages rather than upstream response bodies, which may contain secrets.

Updates request a native configuration backup. A coordinated upstream database migration may prevent rollback, so the package declares rollback `not-guaranteed`. Media remains on the drive when the package is removed. Future external-player integrations must use an agreed MOS interface; the current package declares none.
