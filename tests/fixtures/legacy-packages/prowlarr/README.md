# Prowlarr package

Prowlarr 3.1.0.5799, LinuxServer build `3.1.0.5799-ls171`. The Dockerfile pins the multi-platform manifest digest. Lab validation targets amd64; arm64 has not been runtime-tested.

MOS generates a 32-character hexadecimal API key and passes it as `MOS_API_KEY`. The bootstrap writes it to `config.xml` only on a fresh volume; a mismatch on restart fails closed. `/config` contains the database, application settings and API key and belongs in encrypted configuration backups. Do not copy it into bug reports.

The upstream init system starts as root to initialise the named volume, then runs Prowlarr as UID/GID 1000. No privileged mode, host paths, host networking, published Docker ports or Docker socket are requested. The manifest cannot currently request cgroup limits or dropped capabilities.

`mos-account` receives the administrator password only as JSON on stdin. It waits for the real API, updates the host configuration through `/api/v1/config/host`, enables forms authentication for every address, disables analytics and in-app automatic updates, and checks sign-in. It never writes the supplied password to package configuration, child arguments, environment variables, logs or temporary files. Prowlarr stores its own password verifier in its database.

The health probe is `/ping`. It checks process readiness, not indexer credentials or stack integrations. No indexers are provisioned. The administration address is `ext-arrchive-prowlarr.<suite-domain>`, protected by the app's account; MOS controls the holding page until account creation succeeds. Reachability follows the server's MOS HTTPS configuration.

No Homepage tile is contributed for this administrative service. Open it through MOS Apps. App uninstall deletes the package's configuration volume under the existing MOS lifecycle contract. There is no bulk media volume in this package.

This is an unverified external package. The privacy notes are preliminary; no completed MOS privacy posture or network-silence claim is supplied.
