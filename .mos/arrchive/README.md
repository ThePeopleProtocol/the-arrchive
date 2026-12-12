# Arrchive package technical reference

Eight services run on one MOS package network: `gateway` (8080), `arrchive` (8088), `jellyfin` (8096), `seerr` (5055), `radarr` (7878), `sonarr` (8989), `prowlarr` (9696) and `qbittorrent` (8080). Each has a package-owned digest-pinned Dockerfile. The front page reuses the already pinned Node runtime from the Seerr image; it does not start a second Seerr server. The unprivileged Caddy gateway has no persistent volumes and leaves HTTPS termination to MOS.

The primary route opens the front page through the gateway. `/sources/`, `/movies/` and `/series/` use Prowlarr, Radarr and Sonarr's supported URL-base and external-authentication settings, with Caddy `forward_auth` checking the project's administrator session before each page, asset, API request and WebSocket upgrade. Their previous suffix hosts redirect to those paths and no longer route directly to the managers. The downloader now opens at `/downloads/`, with its former suffix host redirecting there. Suffix routes `-watch` and `-requests` retain Jellyfin and Seerr's existing sign-in. Public URLs retain MOS's external-source namespace. No public controller ports or MOS authentication changes are requested.

The HTTPS session cookie is host-only, HttpOnly, SameSite=Strict and uses the `__Host-` prefix. The gate rejects viewer accounts, expired sessions, foreign origins on writes/upgrades, and requests that supply only a manager API key. Every project session, including viewers, is rechecked through Jellyfin, cached for at most five seconds. Gateway requests do not forward the project cookie to managers. Authentication is checked when a live connection opens; Caddy bounds existing streams to one minute, and reconnections recheck the session. Logout blocks new requests immediately. No native HTML, scripts or login pages are rewritten.

## Storage and compatibility

The `Media` folder is mounted at `/data` in Radarr, Sonarr and qBittorrent with write access, and in Jellyfin and the front page with read-only access. Downloads use `/data/downloads/torrents/{movies,tv}`; libraries use `/data/media/{movies,tv}`. A shared filesystem permits hardlink imports when it supports them; exFAT uses the managers' ordinary copy fallback and needs space for both copies while seeding. Service configuration and Jellyfin cache use separate named volumes; media files are not configuration volumes.

`additionalMounts` is implemented on MOS staging for the unreleased MOS 0.25.0 alongside writable folders. The minimum-version guard blocks earlier MOS installations. MOS runs Radarr, Sonarr and qBittorrent as UID/GID 61000 and gives their configuration volumes to that identity; the package does not override them with `PUID`, `PGID` or `UMASK`, and its setup helpers create folders as that current user. Prowlarr has no media mount and retains its separate image-managed identity. No platform implementation or fallback host mount is shipped. The front-page health endpoint also refuses readiness if its media mount is absent. Native installation and generated-media browser workflows passed on the HP lab's physical NTFS drive with this model; exact versions and lifecycle evidence are recorded in the repository's [validation record](../../docs/VALIDATION.md).

## Accounts and keys

MOS supplies one administrator input through the package's `account` command on stdin. The command first checks that the media folder is readable, then provisions Jellyfin, verifies the administrator and prepares Seerr, qBittorrent and API integrations. Radarr, Sonarr, Prowlarr and qBittorrent use the administrator's project session instead of separate passwords. A missing or unreadable folder returns a non-retryable setup failure before changing accounts; this is not a writer-permission test. Repeating it updates the same administrator accounts. No owner password is placed in an environment variable, command argument, package setting or file. The server renders Watch and Discover links directly into the public page, without requiring JavaScript or an extra settings sign-in. Settings authenticate through Jellyfin; session tokens are held only in memory and expire after twelve hours or a process restart. Ordinary Jellyfin users can open Watch and Discover; quality, source-management links and advanced controls are shown only to administrators, and the settings API independently enforces that role.

MOS generates separate keys for Radarr, Sonarr, Prowlarr, Seerr and qBittorrent. The first four use 16-byte hexadecimal keys; qBittorrent uses 21-byte base64url material. They are projected only into services that require them. Jellyfin issues its own machine key, retained in the private `arrchive-config` volume with mode 0600. These machine credentials are included in configuration backups through the normal volume/secret paths.

`arrchive-settings.json` holds the non-secret quality choice. The front page applies it through Seerr's supported APIs to both manager defaults; if application fails it tries to restore the previous defaults. Manager profile definitions are seeded once and existing definitions are preserved. No additional quality-profile service runs.

## Readiness and operation

`/health` checks media mount presence and all six component endpoints before MOS invokes the account command. It establishes runtime availability, not readable/writable media or a configured search source. The account command performs its readable-folder check separately so a permanent permission failure does not consume MOS's startup-health wait. Account and quality changes also require a writable configuration directory before changing other services. After setup, authenticated `/api/status` includes readable storage, service reachability and configured source count. The browser refreshes status on return and every fifteen seconds without replacing an unsaved quality selection; an expired settings session returns to sign-in. Source credentials and availability remain managed in Prowlarr.

Manager and downloader administration routes require the project administrator session; Jellyfin and Seerr retain their own supported sign-in. These routes follow MOS's existing suite exposure. Startup and retry errors use bounded messages rather than upstream response bodies, which may contain secrets.

Updates request a native configuration backup. A coordinated upstream database migration may prevent rollback, so the package declares rollback `not-guaranteed`. Media remains on the drive when the package is removed. Future external-player integrations must use an agreed MOS interface; the current package declares none.

## Authentication lifecycle and remaining integrations

MOS account changes write a new non-secret revocation epoch before changing a
credential. The hub checks it on every request. A failed partial reset leaves
sign-in unavailable until MOS successfully retries; an old project session does
not survive that failure. Each browser login has a unique Jellyfin device/token,
and project logout revokes that token without logging out another browser.
Queued quality changes recheck authorization before executing. Jellyfin's native
password API revokes the affected user's old tokens, including paired devices.
The narrowly scoped, documented `JELLYFIN_Serilog__MinimumLevel__Override__Emby.Server.Implementations.Session.SessionManager`
setting keeps that category at Warning: its default Information messages contain
logout access tokens. Other categories and all warnings/errors remain available.
This prevents new token-bearing messages; existing historical logs are not erased.

qBittorrent uses its supported authentication-subnet whitelist for **only the
current gateway IPv4 address (`/32`)**, never the whole Docker network or LAN.
Its forwarded-IP interpretation and localhost bypass are disabled. The hub
reconciles the gateway address through Docker DNS, and disables whitelist bypass
if resolution is unavailable or not private. Every public page and API route is
behind the administrator gate, including APIs that accept integration keys.
Private service-to-service API keys remain unchanged. The gateway strips browser
cookies, Authorization and forwarded client-address headers. qBittorrent's native
logout endpoint ends the current project session. No password forwarding, public
API exceptions, WebUI patching or extra persistent volume is involved.
[Proxy setup](https://github.com/qbittorrent/qBittorrent/wiki/NGINX-Reverse-Proxy-for-Web-UI)
and [supported preferences](https://github.com/qbittorrent/qBittorrent/wiki/WebUI-API-%28qBittorrent-5.0%29?oldformat=true)
describe the upstream mechanisms.

The authenticated device section supplies addresses, the signed-in username and
copy buttons. Its pairing form calls Jellyfin's official
[Quick Connect API](https://jellyfin.org/docs/general/server/quick-connect/) using
the current user's token. It cannot choose another user's ID. Six-digit input,
same-origin writes, session validation and an attempt limit protect approval.
Only approve codes displayed on your own devices. No machine keys are exposed.
Seerr-compatible client availability and accepted authentication methods vary;
this does not claim that Seerr ships an official TV client.

**Seerr's existing sessions survive a password change in MOS.** Its installed
3.5.2 release provides login/logout and Quick Connect, but no supported API to
revoke all of a user's browser sessions. Logout is local to the supplied Seerr
session; changing the Jellyfin password does not invalidate Seerr's independent
30-day session. This was reproduced on disposable accounts, and is disclosed in
the device section. The project does not manipulate Seerr's session database,
rotate an undocumented internal secret, inject a shared administrator API key
into its WebUI, or claim shared logout. See the upstream
[authentication middleware](https://github.com/seerr-team/seerr/blob/v3.5.2/server/middleware/auth.ts)
and [authentication routes](https://github.com/seerr-team/seerr/blob/v3.5.2/server/routes/auth.ts).

Jellyfin Web has no supported core handoff for silently inheriting the project's
browser login. Available OIDC plugins add another dependency and commonly write
the Web client's credential storage; native clients also need their own flow.
Seerr's OIDC preview is not a stable integration contract. Those integrations
are held rather than introducing an identity provider, browser-storage rewriting,
or experimental builds. Watch and Discover therefore remain public navigation
links, explicitly describing their separate sessions. Official upstream logos
identify the services; [artwork sources and attribution](brand/CREDITS.md) are
shipped with the package.

## Guided source setup boundary

Prowlarr already owns the live provider definitions, URL alternatives, test API,
category capabilities, priorities and synchronization. A guided installer should
consume that schema instead of copying a tracker database. It should test a small
reviewed allowlist from the user's server, accept only providers with relevant
movie/TV categories, preserve existing configuration, report per-provider errors,
and never weaken TLS or install CAPTCHA/proxy bypasses automatically. A passing
test confirms reachability, not reputation, content safety, permission to use a
provider or future availability. Adding every reachable provider increases
outbound requests and duplicates without establishing trust.

No tracker allowlist or automatic source addition is shipped: deciding which
third-party providers the project endorses needs an explicit curation policy.
The current improvement reports missing automatic-search indexers separately
for movies and series, rather than treating a raw source count as usable setup.
[Prowlarr's guide](https://wiki.servarr.com/prowlarr/quick-start-guide) documents
its category filtering, tests and 1?50 priority scale. No existing source is
changed by viewing this status.

The pinned Servarr builds can emit integration keys in their unfiltered console
HTTP-error messages even though their native file targets cleanse those values.
The supported `<APP>__LOG__CONSOLELEVEL=off` setting disables that console target
in these images. Native information/warning/error logs remain in their normal
configuration volumes and their own System / Log Files screens. This trades the
raw container-console feed for the upstream sanitized logs; it does not lower
the native file log level or rewrite binaries. Both console and native file logs
are checked with generated keys during isolated qualification.
