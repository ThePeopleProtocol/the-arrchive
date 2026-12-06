# radarr

Independent, unverified Arrchive community package. This package is under development; complete-stack qualification is not yet established.

Configuration is stored in its own named volume and included in native MOS configuration backups. Shared media is granted through the private MOS shared-storage PoC, is outside those backups and survives package removal. No indexers, provider memberships, external credentials or media are bundled.

The image is pinned to an immutable digest resolved on 2026-12-04. Package-owned automation uses upstream configuration mechanisms and APIs. An actual runtime privacy review remains pending; no verified-catalog status is claimed.

Reconciliation seeds `Arrchive Storage Saver` from the upstream `HD-720p` profile and `Arrchive Balanced` from `HD-1080p`. `Arrchive Blu-ray` uses the 1080p profile with only 1080p Blu-ray qualities allowed. New managed profiles disable automatic upgrades. Existing profiles, including local edits, are retained. The pack's request preset selects Seerr's default profile; it does not reassign existing movies or change global size, codec, language or HDR rules.
