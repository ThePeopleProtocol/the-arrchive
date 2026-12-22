# Arrchive package technical reference

Nine services run on one MOS package network: `gateway` (8080), `arrchive` (8088), `jellyfin` (8096), `seerr` (5055), `radarr` (7878), `sonarr` (8989), `prowlarr` (9696), `qbittorrent` (8080) and `unpackerr` (5656, internal monitoring only). Each has a package-owned digest-pinned Dockerfile. The front page reuses the already pinned Node runtime from the Seerr image; it does not start a second Seerr server. The unprivileged Caddy gateway has no persistent volumes and leaves HTTPS termination to MOS.

This nine-service development package exceeds the eight-service runtime limit on the evaluated MOS 0.25.0 revision. The [eight-service 0.4.7 preview](https://github.com/ThePeopleProtocol/the-arrchive/tree/v0.4.7) passes that runtime gate. See the [validation record](../../docs/VALIDATION.md#native-candidate-and-single-file-archives-2026-12-18).

The primary route opens the front page through the gateway. `/sources/`, `/movies/` and `/series/` use Prowlarr, Radarr and Sonarr's supported URL-base and external-authentication settings, with Caddy `forward_auth` checking the project's administrator session before each page, asset, API request and WebSocket upgrade. Their previous suffix hosts redirect to those paths and no longer route directly to the managers. The downloader now opens at `/downloads/`, with its former suffix host redirecting there. Suffix routes `-watch` and `-requests` retain Jellyfin and Seerr's existing sign-in. Public URLs retain MOS's external-source namespace. No public controller ports or MOS authentication changes are requested.

The HTTPS session cookie is host-only, HttpOnly, SameSite=Strict and uses the `__Host-` prefix. The gate rejects viewer accounts, expired sessions, foreign origins on writes/upgrades, and requests that supply only a manager API key. Every project session, including viewers, is rechecked through Jellyfin, cached for at most five seconds. Gateway requests do not forward the project cookie to managers. Authentication is checked when a live connection opens; Caddy bounds existing streams to one minute, and reconnections recheck the session. Logout blocks new requests immediately. No native HTML, scripts or login pages are rewritten.

## Storage and compatibility

The `Media` folder is mounted at `/data` in Radarr, Sonarr, qBittorrent and Unpackerr with write access, and in Jellyfin and the front page with read-only access. Downloads use `/data/downloads/torrents/{movies,tv}`; libraries use `/data/media/{movies,tv}`. A shared filesystem permits hardlink imports when it supports them; exFAT uses the managers' ordinary copy fallback and needs space for both copies while seeding. Service configuration and Jellyfin cache use separate named volumes; media files are not configuration volumes.

`additionalMounts` is implemented on MOS staging for the unreleased MOS 0.25.0 alongside writable folders. The minimum-version guard blocks earlier MOS installations. MOS runs Radarr, Sonarr, qBittorrent and Unpackerr as UID/GID 61000 and gives their configuration volumes to that identity; the package does not override them with `PUID`, `PGID` or `UMASK`, and its setup helpers create folders as that current user. Prowlarr has no media mount and retains its separate image-managed identity. No platform implementation or fallback host mount is shipped. The front-page health endpoint also refuses readiness if its media mount is absent. Native installation and generated-media browser workflows passed on a physical NTFS drive with this model; exact versions and lifecycle evidence are recorded in the repository's [validation record](../../docs/VALIDATION.md).

## Accounts and keys

MOS supplies one administrator input through the package's `account` command on stdin. The command first checks that the media folder is readable, then provisions Jellyfin, verifies the administrator and prepares Seerr, qBittorrent and API integrations. Radarr, Sonarr, Prowlarr and qBittorrent use the administrator's project session instead of separate passwords. A missing or unreadable folder returns a non-retryable setup failure before changing accounts; this is not a writer-permission test. Repeating it updates the same administrator accounts. No owner password is placed in an environment variable, command argument, package setting or file. The server renders Watch and Discover links directly into the public page, without requiring JavaScript or an extra settings sign-in. Settings authenticate through Jellyfin; session tokens are held only in memory and expire after twelve hours or a process restart. Ordinary Jellyfin users can open Watch and Discover; quality, source-management links and advanced controls are shown only to administrators, and the settings API independently enforces that role.

MOS generates separate keys for Radarr, Sonarr, Prowlarr, Seerr and qBittorrent. The first four use 16-byte hexadecimal keys; qBittorrent uses 21-byte base64url material. They are projected only into services that require them. Jellyfin issues its own machine key, retained in the private `arrchive-config` volume with mode 0600. These machine credentials are included in configuration backups through the normal volume/secret paths.

`arrchive-settings.json` holds the non-secret quality choice. The front page applies it through Seerr's supported APIs to both manager defaults; if application fails it tries to restore the previous defaults. Manager profile definitions are seeded once and existing definitions are preserved. No additional quality-profile service runs.

On a new installation, `arrchive-onboarding.json` in the same configuration
volume records the current setup step. Sources can be deferred. Quality is saved
before setup completes. Save & exit ends the Arrchive session, and signing in
again resumes the saved step. Existing installations with an account record
start in the completed state when they first receive this update. Account
changes preserve setup progress.

After setup, the regular Arrchive URL opens Jellyfin. Use `/?view=settings`
on the Arrchive host to manage sources, request quality, devices, and advanced
tools. The MOS setup guide provides a copyable settings address. Browser Back
from an Arrchive-to-Jellyfin handoff offers an Arrchive settings link.
Manager deep links and the explicit settings destination survive Arrchive
sign-in. Jellyfin and Seerr still manage their own sessions.

## Jellyfin Web appearance

The package applies its Home theme through Jellyfin Branding Custom CSS. It
changes the missing-art placeholders for Movies and Series and keeps the
library images, item links, and Enhanced Discover integration. Disable it in
**Arrchive settings → Advanced tools → Arrchive theme for Jellyfin Web** and
select **Save appearance**, then reload Jellyfin. This removes the marked theme
block and preserves other Custom CSS and the Discover label.

In Jellyfin Web, open the account menu and select **Arrchive engine room**.
The link opens Arrchive settings in a new tab. On layouts that open Jellyfin
Settings directly from the account button, the link appears in that settings
list. Jellyfin administrators see the link. Arrchive still checks the account's
permissions when opening its settings.

## Archive extraction

Unpackerr 1.1.1 runs as a background service on the package network. It uses the managers' existing machine keys and their supported torrent queue APIs; it does not watch arbitrary media folders. Both URL bases match the managers (`/movies`, `/series`). Manager-reported paths and configured fallback paths refer to `/data/downloads/torrents/{movies,tv}`. There is no public Unpackerr route or additional owner account to configure.

One worker polls every 30 seconds, with a 30-second completed-download delay. Original archive deletion is disabled for both managers. Extracted download files become eligible for cleanup five minutes after import; library files and original archives remain. Configuration, bounded logs and restart history live in `unpackerr-config`. Upstream extraction-size limits remain in effect (75 GB for Radarr and 20 GB for Sonarr); password-protected archives require credentials this package does not collect. Disc-image extraction is not enabled.

Internal readiness uses an authenticated `/api/stats` request. MOS generates a 48-byte hexadecimal machine credential; the API key has only stats/queue/history read permissions. The private Web UI also has a generated machine login, and no UI port is published. No user password is stored or forwarded.

The managed qBittorrent clients use Subfolder content layout (value 2) for new torrents. Radarr can import an extracted video from that subfolder. The pinned Sonarr follows the archive file path for a single-file torrent and rejects the archive extension even when the extracted video is beside it. Archive handling remains experimental. Qualification uses a temporary Torznab fixture, automatic Prowlarr synchronization and real Radarr/Sonarr selection under the existing quality rules.

## Readiness and operation

`/health` checks media mount presence and all seven component endpoints before MOS invokes the account command. It establishes runtime availability, not readable/writable media or a configured search source. The account command performs its readable-folder check separately so a permanent permission failure does not consume MOS's startup-health wait. Account and quality changes also require a writable configuration directory before changing other services. After setup, authenticated `/api/status` includes readable storage, service reachability and configured source count. The browser refreshes status on return and every fifteen seconds without replacing an unsaved quality selection; an expired settings session returns to sign-in. Source credentials and availability remain managed in Prowlarr.

Manager and downloader administration routes require the project administrator session; Jellyfin and Seerr retain their own supported sign-in. These routes follow MOS's existing suite exposure. Startup and retry errors use bounded messages rather than upstream response bodies, which may contain secrets.

Updates request a native configuration backup. A coordinated upstream database migration may prevent rollback, so the package declares rollback `not-guaranteed`. Media remains on the drive when the package is removed. Future external-player integrations must use an agreed MOS interface; the current package declares none.

## Authentication lifecycle and remaining integrations

MOS account changes write a new non-secret revocation epoch before changing a
credential. The hub checks it on every request. A failed partial reset leaves
sign-in unavailable until MOS successfully retries; an old project session does
not survive that failure. Each password browser login has a unique Jellyfin device/token,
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
the current user's token, or the explicitly linked owner ID for MOS sign-in. Browser input cannot choose another user's ID. Six-digit input,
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

## Optional MOS owner sign-in

The package declares MOS staging's `oidc` contract. External packages are opted
out until the owner enables **Sign in with My Own Suite** in MOS. The hub reads
`MOS_OIDC_ISSUER`, `MOS_OIDC_CLIENT_ID`, `MOS_OIDC_CLIENT_SECRET` and
`MOS_OIDC_SUBJECT` from that projection. The client secret also reaches Jellyfin,
which stores its private machine credential in its protected configuration volume. Its administrator API never returns that secret.

The hub uses pinned `openid-client` 6.9.1 with authorization code, S256 PKCE,
one-use browser-bound state, nonce, issuer/audience checks and explicit RS256
signature verification. Pending transactions expire after five minutes. OIDC
sessions live only in memory and expire within fifteen minutes or the ID token's
expiry, whichever is earlier. Userinfo and the linked Jellyfin administrator's
current policy are rechecked with the same five-second maximum cache as local
sessions. MOS password changes to this app still rotate the project epoch.

The stable MOS owner subject links to the already provisioned Jellyfin user ID.
Migration uses only this package's recorded administrator, never an email or name
from an incoming token. A conflicting identity link fails closed. Household
accounts and project/Jellyfin password sign-in remain available.

Jellyfin uses the pinned community `nicoflink/jellyfin-oidc-plugin` 0.2.1.0. Its
release ZIP is SHA-256 verified at image build time. Configuration and explicit
account links use its administrator APIs. Account creation, permission sync,
and administrator-group sync are disabled. Password login stays allowed. The native login page is unchanged; the project Watch tile uses the plugin directly. The
project does not rewrite native pages or credential storage; the plugin owns
its supported web login flow. The GPL license, pinned corresponding-source archive and bundled-library license notices ship with the image at `/opt/project-sso` and `/opt/project-sso-source`. An OIDC-signed-in owner's Watch tile opens that provider directly;
password-signed-in household members retain the ordinary Jellyfin entry point.

**Sign-out remains per application.** MOS's staging provider has known logout and
revocation gaps. A MOS logout must not be presented as ending all already issued
app sessions. Seerr 3.5.2 still has no stable OIDC integration in this package;
its experimental preview is not shipped. Watch and Discover therefore remain
public navigation links, with their separate sessions explained. Official logos
and [artwork attribution](brand/CREDITS.md) identify the services.

## Jellyfin discovery preview

Open **Watch** and use **Discover** in Jellyfin to browse Seerr's trending, popular and
upcoming titles. Search for a missing movie or series and select **Request**
in the **Discover on Seerr** results. Jellyfin Home also has a **Requests**
control. The standalone
**Discover & request** tile is available for comparison. In Jellyfin's Modern
layout, look for **Discover** and the download icon in the header. The preview uses
Jellyfin's server-served web interface. On native TV clients you can continue
watching, and use Jellyfin Web on another device to discover and request.

The Jellyfin image builds [Jellyfin Enhanced 12.19.0.0](https://github.com/n00bcodr/Jellyfin-Enhanced/releases/tag/12.19.0.0)
with Arrchive's administrator menu entry. The image includes the pinned
GPL-3.0 source and the added JavaScript in `/opt/project-enhanced-source`.
Arrchive configures the plugin during background
reconciliation after account setup. The plugin proxies requests to Seerr using
the internal integration key and links viewers by Jellyfin user ID. On first
use, an unlinked Jellyfin viewer is imported with Seerr's default user
permissions. Seerr continues to enforce permissions, quotas and approval
settings. Jellyfin administrators can review links in **Dashboard → Plugins →
Jellyfin Enhanced → Seerr → Permission Audit**.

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

Two opt-in presets use reviewed primary addresses and Prowlarr's live schemas.
Each configuration is tested before it is saved; failures are skipped, existing
providers are preserved, and retries do not duplicate them. The background job
rechecks its initiating administrator's authorization before writes and sync.
Neither preset runs automatically. Provider concerns and a copyright notice are
visible before adding anything; a connection test is not a safety endorsement.
The repository's `docs/SOURCE_PRESETS.md` records the curation policy. Manual
public/private source management remains in Prowlarr. Readiness reports missing
movie/series automatic-search indexers independently of the raw source count.

The pinned Servarr builds can emit integration keys in their unfiltered console
HTTP-error messages even though their native file targets cleanse those values.
The supported `<APP>__LOG__CONSOLELEVEL=off` setting disables that console target
in these images. Native information/warning/error logs remain in their normal
configuration volumes and their own System / Log Files screens. This trades the
raw container-console feed for the upstream sanitized logs; it does not lower
the native file log level or rewrite binaries. Both console and native file logs
are checked with generated keys during isolated qualification.
