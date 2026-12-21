# Native MOS contracts needed by The Arrchive

Superseded architecture, 2026-12-06: the maintainer declined general cross-app storage and recommended one multi-container MOS package. The active proposal is [issue #378](https://github.com/rpuls/my-own-suite/issues/378), allowing a single package-owned drive folder to be mounted into several services. The existing private pack/storage implementation and analysis below are historical evidence, not the current upstream plan. No production workaround is used while that manifest contract is discussed. The native quality-field dropdown is also unavailable in ordinary app manifests; quality selection now belongs to Arrchive's own interface.

Baseline inspected on 2026-12-04: installed MOS 0.24.0, source commit `6ca05f64e134c03a17d5702ade18c99adc75c650`. These are findings against that source, not assumptions about all future MOS releases.

## Private prototype status

The prototype MOS 0.25.0 development build implemented shared-storage grants, measured storage suitability, and coordinated pack setup. Its pack contract combines this repository's five community recipes with core Jellyfin and ten declared connections. Released MOS 0.24.0 lacks these capabilities.

The storage foundation has passed real NTFS grants, revocation, independent updates, provider removal, reboot, drive reattachment, and native configuration backup/restore drills. All six real applications have also passed account and API integration checks, native movie and television request-to-browser-playback checks, browser-led installation with downloads deferred and added later, and same-server configuration recovery with a working post-restore television workflow. See [the validation record](VALIDATION.md) for precise scope; basic request-quality presets are available, while administration-route isolation and advanced language, HDR and 4K preferences remain gaps. The upstream PR remains deferred.

The following blocker analysis describes the original released-platform gaps and the boundaries the prototype must preserve.

## Supported external catalog

The [package documentation](https://myownsuite.org/docs/reference/app-packages/) defines `.mos/<package-id>/manifest.json` for a multi-app public repository. No custom registry, official catalog signature or trust claim belongs in this repository. MOS resolves a source to a commit, validates it and installs an independent snapshot. External packages remain unverified. Our first package reuses MOS's generated secrets, account command, named configuration volume, health probe and native lifecycle.

The existing official Jellyfin package should be reused where compatible. A community package must not impersonate an official package. Privacy reviews must be based on actual evidence; the preliminary notes in our Prowlarr package are not a completed review.

## Blocker: a shared media filesystem

`system-agents/apps/storage.cjs`, `appFolderPath` and `prepareFolders`, place each folder at `<drive>/MOS-files/apps/<packageId>/<folder>`. Independent apps picking the same drive and the same folder name receive different directories. Mount targets inside containers cannot change that identity.

The manifest permits named volumes owned by one service and MOS-selected drive folders. It does not declare a shared storage resource or an access grant to another package's folder. Arbitrary host paths are refused for external packages. The inspected manifest reference also gates writable drive folders on MOS 0.25.0, while the lab identifies itself as 0.24.0; this must be resolved through a real platform release, not by lowering a package's minimum version.

Consequences: separate downloaders, Sonarr, Radarr and Jellyfin cannot yet see one agreed library/download tree through the inspected package contract. Hardlinks, atomic imports, read-only media-server access and library preservation therefore cannot be honestly implemented and tested for the complete pack yet. Named configuration volumes must not be used to hide a bulk media library: MOS uninstall deletes those volumes and backup would treat them as app configuration.

A native solution needs an owner-selected shared resource independent of app lifetime, with explicit per-service subpath grants and access modes. It must support one common mount containing source and destination for importing apps, a downloads-only writer, and a read-only media reader. Grants, missing-drive behavior, permissions, backup scope and removal must remain enforced by MOS. Runtime file, rename and cross-container hardlink tests must establish the actual filesystem behavior; path layout alone proves nothing.

## Blocker: coordinated installation and setup

The source registry lists independent packages. The inspected schema and installation routes have no pack declaration, shared configuration model or pack installation transaction. A repository publishing six packages is a catalog, not one installable product. Owners would still choose and configure packages separately.

The existing provisional capability mechanism already provides the right basis for app-to-app connections. ONLYOFFICE exports its endpoint and scoped JWT; Seafile consumes those values through an allowlisted environment target. `AppPackageService.connectIntegration` reapplies the consumer and asks the app agent to connect the packages' networks. `networkConnectRequest` chooses which package joins the other's network; lifecycle reconciliation restores the relationship after containers are recreated. This is supported MOS behavior and should be reused for media-app connections, not replaced with manually managed Docker networks.

For example, Prowlarr could export its API endpoint and key, and a compatible consumer could receive them through an integration slot. Package-owned reconciliation could then call the upstream app's official API. Each relationship still needs its own tested adapter and correct provider/consumer direction; a network attachment alone does not configure either app. The official Jellyfin package currently declares no media-server capability export.

That connection mechanism grants network reachability and declared configuration/secrets, not filesystem access: it neither mounts a shared volume nor changes `appFolderPath`. ONLYOFFICE can exchange documents with Seafile over HTTP, whereas the download/import/playback workflow needs shared filesystem access. The remaining setup gap is selecting the apps and providers, collecting shared choices and completing the relationships through one resumable installation. Existing connection machinery should remain the foundation.

A native solution needs coordinated choices, conditional dependencies, readiness tracking and resumable installation across independent app snapshots. Integrations should retain provider-scoped secret grants and explicit ownership of managed settings, preserve unrelated settings, and expose configuration-required, degraded and failed states separately. No ARR-specific behavior needs to be put into MOS core merely to run the supported upstream APIs.

## Implementation assessment for an upstream MOS PR

The mount mechanism already existed; ownership, authorization and lifecycle make up most of the platform work. A private implementation now exists, but no upstream implementation PR has been published. Its final review scope should follow the actual integration evidence rather than the original preliminary file-count estimate.

A focused first PR should add shared MOS-managed storage and explicit service grants, reusing the existing connection UI and relationship machinery where suitable. Storage-only connections must not automatically join Docker networks. It should leave the existing private `storage.folders` behavior unchanged and avoid ARR-specific branches in MOS core.

The implementation crosses these areas:

| Area | Required behavior |
| --- | --- |
| Manifest and source gates | Optional shared-storage declarations with bounded mount locations and access requests; canonical schema, semantic checks, reference docs and a minimum-MOS-version gate move together. External-source install and update permission reviews must name file access and require consent for an expansion. |
| State and ownership | Stable storage-resource identity and explicit per-service grants, independent of an app snapshot's lifetime. Removing a connection revokes access; uninstalling an app never deletes shared files or leaves a surviving consumer dependent on a deleted provider snapshot. |
| Runtime projections and app agent | Resolve only MOS-approved resource IDs to host paths, verify grants at the privileged boundary, reject traversal/symlink escapes and undeclared access, and enforce read-only/read-write bind mounts. Agent and Suite Manager contract changes ship in one managed update. |
| Connections UI and lifecycle | Owner sees which folders an app can read or change, approves a grant, and can revoke it. Applying or revoking a mount requires safe container recreation; restart, update, unavailable drives and interrupted operations must preserve the grant's meaning. |
| Backup and recovery | Preserve resource/grant metadata and restore bindings without treating bulk media as an ordinary app configuration volume. A restored instance must not acquire access to an unrelated resource with a reused name. |
| Tests | Real multi-container read/write and read-only checks, denied access without a grant, path escape attempts, revocation after recreation, independent restart/update/uninstall, drive disappearance and restore of relationships. |

A second focused change should address filesystem suitability for persistent shared libraries. `shared/storage-contract.cjs` currently allows app folders on exFAT, NTFS and FAT32, while ext4 is allowed for backups only. Adding ext4 for app data needs correct ownership/mode preparation and appropriate owner-facing guidance; changing an allowlist alone is insufficient. Neither automatic formatting nor moving existing libraries belongs in that change.

For ARR, importing services need source and destination beneath one common filesystem mount; separate bind mounts can defeat hardlinks even on one underlying filesystem, as described by [Linux's link(2) contract](https://man7.org/linux/man-pages/man2/link.2.html). Mount geometry, access boundaries and actual hardlink/rename tests therefore belong in the acceptance criteria. One common workspace grant to an importing service must not be presented as access restricted to one child folder if the service can reach its siblings. The downloader can receive only the downloads subtree, while the media server can receive the media subtree read-only.

Coordinated pack installation is a separate platform concern from shared storage. Both are being prototyped privately against the real stack before proposing upstream review; fixture packages alone do not satisfy the Arrchive acceptance criteria. The eventual PR split should preserve clear storage and orchestration boundaries.

## Remaining gap: administration route exposure

The inspected native route contract declares public HTTPS entry points with a host, service and web/API kind; it has no per-app LAN-only scope. The current pack therefore inherits suite exposure for each app's administration address and states that explicitly during review. Application sign-ins remain required, and no application host ports or router mappings are opened by the recipes, but that does not establish the requested default of keeping administration interfaces off external access. A supported route-access mechanism or another reviewed native product design is needed before claiming that requirement is met. Custom Caddy fragments are not an acceptable package workaround.

## Decisions

- Keep every upstream app an independent MOS package.
- Reuse MOS capability exports, integration slots, scoped secret grants and MOS-managed network connections for app relationships.
- Keep personal hostnames, network addresses, machine paths, device or installation identifiers, credentials, SSH material and private logs outside tracked files. Use environment variables for test targets and synthetic values in examples.
- Do not mount other packages' data by host path, join arbitrary Docker networks, mount the Docker socket, edit MOS's database, forge official trust, or ship a separate privileged installer.
- Do not use manual API-key copying or six separate setup guides as the finished product.
- Do not publish a monolithic six-service package as a substitute for coordinated independent apps.
- Resolve the platform contracts before claiming end-to-end installation, import, playback, backup or recovery works.

The mission and desired final experience remain those in [the project brief](PROJECT-BRIEF.md). These findings identify the native work needed to deliver it; they do not narrow the acceptance criteria.
