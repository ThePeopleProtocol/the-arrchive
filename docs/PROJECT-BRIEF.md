# Project: MOS Media Stack Pack

Architecture update, 2026-12-06: the accepted direction is one MOS media app containing its own Jellyfin, Seerr, managers, source manager and downloader. The remaining MOS proposal is sharing one app-owned folder among services within that package (issue #378). The original brief below is retained as product context; its independent-app/pack implementation assumptions are superseded. Future supported connections to another player remain possible but are not part of this implementation.

## Mission

Build the easiest, most robust, secure and user-friendly ARR stack installer available anywhere, integrated natively into My Own Suite (MOS).

The target audience is someone who wants a self-hosted media server but has little or no technical knowledge. They should not need to understand Docker, Linux, API keys, container networking, filesystem permissions, hardlinks, indexer synchronisation or quality profiles.

This should become a showcase of what MOS can achieve when multiple independent open-source applications are assembled into one coherent product.

We are not trying to invent another ARR application. We are making the existing ecosystem dramatically easier to install, configure, maintain and use.

## 1. Research before implementation

Start by thoroughly investigating:

- The existing MOS repository, package architecture and conventions.
- Existing app packages and pack implementations.
- The MOS integration and capability system.
- Generated secrets, storage management, onboarding, health checks and app lifecycle management.
- Current upstream application versions, APIs, licensing and configuration mechanisms.
- Established ARR community best practices.
- How experienced self-hosting enthusiasts structure their storage, networking and quality profiles.
- Other automated installers such as Saltbox, YAMS, DUMB and DockSTARTer, where relevant.

Do not blindly trust the application recommendations in this prompt. Verify upstream project health, maintenance activity, security history and compatibility before implementation.

Useful starting points:

- https://myownsuite.org/docs/reference/app-packages/
- https://myownsuite.org/docs/reference/architecture/
- https://trash-guides.info/
- https://wiki.servarr.com/docker-guide
- https://wiki.servarr.com/
- https://docs.seerr.dev/
- https://recyclarr.dev/
- https://configarr.de/
- https://github.com/Dictionarry-Hub/profilarr

The current MOS repository is the source of truth for platform capabilities. Public documentation may lag behind the implementation.

## 2. Application selection

### Essential applications

| Application | Responsibility |
|---|---|
| Jellyfin | Media playback and library management |
| Seerr | Media discovery and requests |
| Sonarr | Television management |
| Radarr | Movie management |
| Prowlarr | Centralised indexer management |
| qBittorrent | BitTorrent download client |

### Recommended optional applications

| Application | Responsibility |
|---|---|
| Plex | Alternative or additional media server |
| SABnzbd | Usenet download client |
| Bazarr | Automatic subtitles |
| Profilarr | Quality profile management |
| Recyclarr or Configarr | Declarative quality configuration alternatives |
| Cleanuparr | Download queue maintenance |
| Unpackerr | Archive extraction |
| Gluetun | Optional VPN isolation |
| qui | Improved qBittorrent management |
| Maintainerr | Rules-based media retention |

Investigate whether each optional application is genuinely beneficial for a non-technical user.

Do not install applications simply because they are popular. Every additional service introduces maintenance, resource consumption and potential security vulnerabilities.

Select one authoritative quality profile management mechanism. Do not have multiple services fighting over the same configuration.

Jellyfin should be the default media server because it is open source, self-hosted and does not require an external account.

Plex should be supported as an alternative or additional server if technically practical.

Music, audiobooks, ebooks, comics and advanced transcoding should be considered future extensions rather than requirements for the first release.

## 3. Desired user experience

The installation should feel like installing a single product.

### Step 1: Choose media server

Present simple choices:

- Jellyfin (recommended)
- Plex
- Both, if supported

Explain the differences in plain language.

### Step 2: Choose storage

Allow the user to select an appropriate MOS-managed storage location.

Display:

- Available storage capacity.
- Estimated media capacity.
- Any filesystem limitations.
- Whether hardlinks and atomic moves are supported.
- Whether the location is suitable for the selected applications.

Automatically create the required directories and configure permissions.

Never silently reformat disks, move existing libraries or overwrite existing data.

### Step 3: Choose download methods

Allow users to choose:

- BitTorrent
- Usenet
- Both
- Configure later

Explain that download sources, memberships, provider credentials and authorised access must be supplied by the user.

Do not bundle copyrighted media, tracker credentials, unauthorised sources or mechanisms for circumventing access controls.

The installation should still succeed without a configured download source.

### Step 4: Media preferences

Offer understandable presets instead of exposing complex ARR configuration.

Suggested presets:

- Storage saver
- Balanced (recommended)
- High quality
- Maximum quality

Allow users to configure:

- Maximum resolution.
- Preferred audio languages.
- Preferred subtitle languages.
- HDR preferences.
- Whether existing media should be upgraded automatically.
- Reasonable size limits.
- Compatibility with common playback devices.

Translate these choices into properly researched and tested ARR quality profiles and custom formats.

Do not simply interpret 4K as always better than 1080p.

Consider codec compatibility, bitrate, HDR format, audio compatibility and unwanted transcoding.

### Step 5: Review and install

Show:

- Selected applications.
- Storage location.
- Expected resource requirements.
- Optional subscriptions required by external services.
- Network exposure.
- Any actions that require user involvement.

One installation action should deploy the selected applications and establish all supported integrations.

### Step 6: Ready to use

After installation, present a clear success screen.

Primary actions:

- Open media player.
- Discover and request media.
- Configure download sources.
- Manage the media stack.

Do not send users through six separate application onboarding wizards if MOS can safely complete them instead.

## 4. Native MOS architecture

Use existing MOS primitives wherever possible.

Each application should remain an independently manageable MOS application with its own:

- Manifest.
- Version.
- Privacy review.
- Health checks.
- Persistent configuration.
- Backup policy.
- Update lifecycle.
- Dashboard integration.
- Documentation.

The pack should describe the composition of these applications, their relationships, shared requirements and coordinated onboarding.

Avoid creating a monolithic Docker image or a giant opaque container bundle.

Avoid hardcoding ARR-specific behaviour into the MOS platform core when a reusable capability or integration mechanism can express it.

If MOS lacks a primitive required for this use case, investigate whether a general-purpose platform improvement would solve the problem elegantly.

Potential reusable primitives include:

- Shared storage capabilities.
- Pack-level configuration.
- Conditional application dependencies.
- Multi-application onboarding.
- Integration reconciliation.
- Ordered installation and readiness dependencies.
- Pack-level health aggregation.
- Secure API-based application provisioning.

These are suggestions, not instructions to introduce unnecessary abstractions. First inspect what already exists.

## 5. Automatic application integration

Automatically establish all relevant relationships between installed applications.

Required relationships:

- Seerr to Jellyfin or Plex.
- Seerr to Sonarr.
- Seerr to Radarr.
- Prowlarr to Sonarr.
- Prowlarr to Radarr.
- Sonarr to the selected download clients.
- Radarr to the selected download clients.
- Sonarr and Radarr to their media root directories.
- Jellyfin or Plex to the media libraries.

Optional relationships:

- Bazarr to Sonarr and Radarr.
- Quality management service to Sonarr and Radarr.
- Cleanuparr to the supported ARR applications and download clients.
- Maintainerr to supported media servers.
- qui to qBittorrent.
- Unpackerr to the relevant applications and download directories.

All API keys, internal passwords and service credentials should be generated or obtained automatically through supported mechanisms.

Use official APIs wherever possible.

Investigate supported configuration-file provisioning where an API is unavailable during bootstrap.

Direct database manipulation should be a last resort and must not be used without explicit justification and compatibility testing.

Never ask the user to copy API keys between applications.

Never expose generated secrets unnecessarily through logs, browser responses, status messages or diagnostics.

External provider credentials that MOS cannot obtain automatically should be collected through secure user-facing configuration.

Any authentication or consent action that genuinely requires human participation should appear as one clearly explained onboarding step.

## 6. Storage architecture

This is critical. Follow established Servarr and TRaSH Guides recommendations.

A conceptual directory structure:

```text
data/
  downloads/
    torrents/
      movies/
      tv/
    usenet/
      incomplete/
      complete/
        movies/
        tv/
  media/
    movies/
    tv/
```

Application configuration should be stored separately from bulk media storage.

Requirements:

- Consistent internal paths across collaborating containers.
- Hardlinks between completed downloads and media libraries when supported.
- Atomic moves when supported.
- No unnecessary duplication of downloaded files.
- Correct UID, GID and group permissions.
- No world-writable directories as a permissions workaround.
- No unnecessary remote path mappings.
- No assumption that every supported filesystem behaves identically.
- Existing media must survive application updates, reinstalls and pack removal.

Investigate how MOS can expose a shared managed storage resource while granting individual services only the access they need.

For example, the downloader should not require unrestricted access to the entire media library.

Sonarr and Radarr must see source and destination paths within a compatible filesystem and mount layout.

Media servers should receive read-only access wherever practical.

Implement actual runtime tests for:

- File creation.
- Permissions.
- Hardlink creation.
- Atomic rename.
- Cross-container file visibility.
- Correct media import.

Do not report hardlink support merely because the directory structure looks correct.

If hardlinks cannot work, explain the limitation and the potential additional storage consumption to the user.

## 7. Security

Treat downloaded content and external services as untrusted.

The pack must be suitable for running alongside a user's sensitive personal applications.

Requirements:

- No privileged containers unless an explicitly selected feature genuinely requires additional capabilities.
- No Docker socket access.
- Non-root execution wherever supported.
- Minimal Linux capabilities.
- Least-privilege storage permissions.
- Minimal inter-container connectivity.
- No unnecessary host port exposure.
- No externally accessible administration interfaces by default.
- Strong generated credentials.
- No default usernames and passwords left active.
- No secrets committed to source control.
- No automatic UPnP or router port forwarding without explicit consent.
- Appropriate resource limits where supported.
- Verified and pinned upstream images or build sources.

Where supported, configure download clients to reject unexpected executable files and suspicious archives.

Investigate whether optional malware scanning before library import can be provided without excessive complexity or resource consumption.

Do not represent antivirus, checksums, TLS, private trackers or invite-only indexers as guarantees that downloaded files are safe.

Keep media parsing libraries and archive extraction components updated.

### Optional VPN

If Gluetun or another VPN integration is offered:

- Route only the intended downloader traffic through the VPN.
- Preserve controlled internal connectivity for ARR integrations.
- Prevent traffic leakage if the VPN disconnects.
- Verify DNS and IPv6 behaviour.
- Detect and report VPN failures.
- Do not silently fall back to an unprotected connection.
- Clearly explain that VPN use is optional and does not make downloaded content trustworthy.

Review this architecture against existing MOS package security policies rather than weakening them to accommodate the pack.

## 8. Automation and reliability

Installation and configuration must be:

- Idempotent.
- Retryable.
- Recoverable.
- Observable.
- Safe to run against partially completed installations.

Handle real-world situations:

- An application starts slowly.
- An API is temporarily unavailable.
- The user already has an application installed.
- An integration already exists.
- Installation fails halfway through.
- External credentials are invalid.
- Storage is full.
- Permissions are incorrect.
- An application changes its API.
- An application is updated independently.
- A download client is replaced.
- A user adds Usenet after initially selecting BitTorrent.
- A user changes their media server.

Do not use arbitrary sleep statements as a substitute for readiness checks.

Reconciliation should inspect the actual application configuration before deciding whether an integration is healthy.

Avoid duplicating integrations, root directories, quality profiles or download clients on subsequent runs.

Preserve unrelated user-created configuration.

If the user modifies a setting manually, do not silently overwrite it unless that setting is explicitly managed by MOS and its ownership is clearly communicated.

## 9. Pack health and diagnostics

A running container is not sufficient evidence that the media stack works.

Provide a pack-level health view with useful diagnostics.

Examples:

- Jellyfin is reachable.
- Seerr is connected to its media server.
- Sonarr is connected to its downloader.
- Radarr is connected to Prowlarr.
- Media directories are writable by the correct services.
- Media directories are readable by the media server.
- Hardlinks are supported.
- Download sources are configured.
- Storage capacity is healthy.
- VPN connectivity is healthy, if configured.

Distinguish between:

- Healthy.
- Configuration required.
- Degraded.
- Failed.

A user who has not configured a download source should see an understandable configuration-required state rather than a broken installation.

Where possible, provide a repair action that safely reconciles the failing integration.

Translate technical errors into useful human language.

For example:

"Your download service is working, but Sonarr cannot access its completed downloads. MOS detected a storage permission problem."

Provide detailed technical diagnostics separately for advanced users.

## 10. Maintenance and updates

Integrate fully with the existing MOS application update mechanisms.

Requirements:

- Independent application updates.
- Versioned application recipes.
- No unpinned `latest` dependencies.
- Compatibility testing between connected applications.
- Clear breaking-change warnings.
- Backup of critical configuration before risky changes.
- Documented recovery procedures.
- No unexpected media deletion.
- No automatic destructive maintenance rules.

Maintainerr and similar deletion automation must be explicitly opted into, with conservative defaults and a preview or dry-run where supported.

Do not enable unattended library deletion by default.

Investigate backup and restoration of application configuration, databases, generated secrets and integration state independently of the potentially enormous media library.

Restoring the stack should not require the user to manually reconnect every application.

## 11. Dashboard and ongoing user experience

The normal user should mainly interact with:

1. Seerr to discover and request media.
2. Jellyfin or Plex to watch media.
3. MOS to manage the installation.

Sonarr, Radarr, Prowlarr and the other administrative applications should remain accessible, but they should not overwhelm the default dashboard.

Investigate a dedicated Media section containing:

- Discover media.
- Watch media.
- Stack health.
- Storage usage.
- Settings.
- Advanced administration.

Where supported by existing MOS architecture, group backend applications separately from everyday user-facing applications.

Provide built-in onboarding guides for playback on televisions, phones and other devices.

Avoid inventing an additional media management frontend if existing MOS functionality and Seerr already provide the necessary experience.

## 12. Testing

Create meaningful automated integration tests.

At minimum, test:

- Fresh installation.
- Installation with no download sources.
- Installation with an existing application.
- Partial installation recovery.
- Repeated integration reconciliation.
- Storage permissions.
- Hardlink behaviour.
- Configuration persistence after restart.
- Application updates.
- Backup and restoration.
- Optional service installation and removal.
- Invalid credentials.
- Unavailable external services.
- Low disk space.
- Secret redaction.
- Pack uninstall while preserving media.

Create a legally distributable test media fixture and use it to verify the complete media import and playback workflow without relying on third-party trackers or copyrighted material.

Test the actual deployed services, not merely mocked successful API responses.

The ultimate acceptance test is whether a non-technical person can install the pack on a clean MOS installation, configure their own authorised content sources, request media and play it without opening a terminal.

## 13. Implementation strategy

### Phase 1: Investigation

Audit MOS, existing packages, integrations, storage capabilities and upstream APIs.

Identify which functionality already exists and which platform improvements are genuinely necessary.

Document architecture decisions and unresolved technical risks.

### Phase 2: Minimal end-to-end stack

Implement the smallest complete working combination:

- Jellyfin.
- Seerr.
- Sonarr.
- Radarr.
- Prowlarr.
- qBittorrent.
- Shared storage.
- Automatic integrations.
- Sensible quality defaults.

Verify installation, restart, import and playback using test fixtures.

### Phase 3: Product experience

Implement coordinated onboarding, storage selection, user-friendly preferences, pack health, diagnostics and repair.

Ensure the workflow genuinely works for non-technical users.

### Phase 4: Optional extensions

Introduce SABnzbd, Bazarr, advanced quality management, VPN support and other applications only after the core experience is robust.

### Phase 5: Production readiness

Complete security reviews, lifecycle tests, documentation, backup and recovery testing, and usability evaluation.

## 14. Definition of done

This project is not finished when the containers are running.

It is finished when:

- A non-technical user can install the stack without terminal commands.
- No internal API keys need to be copied manually.
- Applications are connected automatically.
- Storage paths and permissions are correct.
- Hardlinks work on compatible storage.
- Media quality defaults are sensible.
- Administration interfaces are securely configured.
- Failures are understandable and recoverable.
- Updates preserve media, configuration and integrations.
- The everyday experience is centred around discovering and watching media.
- The entire stack follows native MOS architecture and security principles.

## Final instructions

Work autonomously within the existing repository conventions.

Do not stop after producing a theoretical architecture document. Research, plan, implement and test the actual functionality.

Do not introduce workarounds that compromise the MOS security model.

Do not guess at upstream APIs, configuration schemas or application capabilities. Verify them against actual source code and running instances.

Record technical blockers, architectural decisions, upstream limitations and any functionality that still requires manual interaction.

Distinguish clearly between implemented, tested, partially implemented and proposed functionality.

The ambition is not merely to have an ARR pack available in MOS.

The ambition is to make MOS the obvious recommendation whenever someone asks:

"What is the easiest way to set up a proper self-hosted ARR stack?"
