# Arrchive package technical reference

Seven services run on one MOS package network: `arrchive` (8088), `jellyfin` (8096), `seerr` (5055), `radarr` (7878), `sonarr` (8989), `prowlarr` (9696) and `qbittorrent` (8080). Each has a package-owned digest-pinned Dockerfile. The front page reuses the already pinned Node runtime from the Seerr image; it does not start a second Seerr server.

The primary route opens the front page. Suffix routes `-watch`, `-requests`, `-sources`, `-movies`, `-series` and `-downloads` map to the respective service. Public URLs derive from the primary route's host label, retaining MOS's external-source namespace. No host administration ports are declared.

## Storage and compatibility

The `Media` folder is mounted at `/data` in Radarr, Sonarr and qBittorrent with write access, and in Jellyfin and the front page with read-only access. Downloads use `/data/downloads/torrents/{movies,tv}`; libraries use `/data/media/{movies,tv}`. A shared filesystem permits hardlink imports when it supports them; exFAT uses the managers' ordinary copy fallback and needs space for both copies while seeding. Service configuration and Jellyfin cache use separate named volumes; media files are not configuration volumes.

`additionalMounts` is implemented on MOS staging for the unreleased MOS 0.25.0 alongside writable folders. The minimum-version guard blocks earlier MOS installations. MOS runs Radarr, Sonarr and qBittorrent as UID/GID 61000 and gives their configuration volumes to that identity; the package does not override them with `PUID`, `PGID` or `UMASK`, and its setup helpers create folders as that current user. Prowlarr has no media mount and retains its separate image-managed identity. No platform implementation or fallback host mount is shipped. The front-page health endpoint also refuses readiness if its media mount is absent. Native installation and generated-media browser workflows passed on the HP lab's physical NTFS drive with this model; exact versions and lifecycle evidence are recorded in the repository's [validation record](../../docs/VALIDATION.md).

## Accounts and keys

MOS supplies one administrator input through the package's `account` command on stdin. The command first checks that the media folder is readable, then provisions Jellyfin, verifies the administrator and prepares the other accounts and API integrations. A missing or unreadable folder returns a non-retryable setup failure before changing accounts; this is not a writer-permission test. Repeating it updates the same administrator accounts. No owner password is placed in an environment variable, command argument, package setting or file. The server renders Watch and Discover links directly into the public page, without requiring JavaScript or an extra settings sign-in. Settings authenticate through Jellyfin; its sessions are memory-only cookies and expire after twelve hours or a process restart. Ordinary Jellyfin users can open Watch and Discover; quality, source-management links and advanced controls are shown only to administrators, and the settings API independently enforces that role.

MOS generates separate keys for Radarr, Sonarr, Prowlarr, Seerr and qBittorrent. The first four use 16-byte hexadecimal keys; qBittorrent uses 21-byte base64url material. They are projected only into services that require them. Jellyfin issues its own machine key, retained in the private `arrchive-config` volume with mode 0600. These machine credentials are included in configuration backups through the normal volume/secret paths.

`arrchive-settings.json` holds the non-secret quality choice. The front page applies it through Seerr's supported APIs to both manager defaults; if application fails it tries to restore the previous defaults. Manager profile definitions are seeded once and existing definitions are preserved. No additional quality-profile service runs.

## Readiness and operation

`/health` checks media mount presence and all six component endpoints before MOS invokes the account command. It establishes runtime availability, not readable/writable media or a configured search source. The account command performs its readable-folder check separately so a permanent permission failure does not consume MOS's startup-health wait. Account and quality changes also require a writable configuration directory before changing other services. After setup, authenticated `/api/status` includes readable storage, service reachability and configured source count. The browser refreshes status on return and every fifteen seconds without replacing an unsaved quality selection; an expired settings session returns to sign-in. Source credentials and availability remain managed in Prowlarr.

All component administration routes require their application sign-in and follow MOS's existing suite exposure. There is no separate per-route network-isolation feature. Startup and retry errors use bounded messages rather than upstream response bodies, which may contain secrets.

Updates request a native configuration backup. A coordinated upstream database migration may prevent rollback, so the package declares rollback `not-guaranteed`. Media remains on the drive when the package is removed. Future external-player integrations must use an agreed MOS interface; the current package declares none.
