# Native MOS contracts needed by The Arrchive

Baseline inspected on 2026-12-04: installed MOS 0.24.0, source commit `6ca05f64e134c03a17d5702ade18c99adc75c650`. These are findings against that source, not assumptions about all future MOS releases.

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

## Decisions

- Keep every upstream app an independent MOS package.
- Reuse MOS capability exports, integration slots, scoped secret grants and MOS-managed network connections for app relationships.
- Keep lab credentials, SSH material and GitHub authentication outside tracked files.
- Do not mount other packages' data by host path, join arbitrary Docker networks, mount the Docker socket, edit MOS's database, forge official trust, or ship a separate privileged installer.
- Do not use manual API-key copying or six separate setup guides as the finished product.
- Do not publish a monolithic six-service package as a substitute for coordinated independent apps.
- Resolve the platform contracts before claiming end-to-end installation, import, playback, backup or recovery works.

The mission and desired final experience remain those in [the project brief](PROJECT-BRIEF.md). These findings identify the native work needed to deliver it; they do not narrow the acceptance criteria.
