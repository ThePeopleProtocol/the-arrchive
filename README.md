# The Arrchive

A native [My Own Suite (MOS)](https://myownsuite.org/) media stack pack, aiming to make a self-hosted media server easy to install, connect, and maintain.

## Project status

Initial project setup. The pack is not implemented or ready to install yet.

## Planned core stack

- Jellyfin for media playback.
- Seerr for discovery and requests.
- Sonarr and Radarr for television and movie management.
- Prowlarr for indexer management.
- qBittorrent for downloads from user-configured, authorised sources.

## Design goals

- Independently manageable MOS applications with coordinated onboarding.
- Automatic integrations without manually copying internal API keys.
- Shared storage with verified permissions and hardlink support where available.
- Secure defaults, useful health checks, and recoverable configuration.
- Updates and pack removal that preserve existing media.

## First implementation milestone

Investigate the current MOS package, integration, and storage architecture, then build and test the smallest complete stack using legally distributable media fixtures.
