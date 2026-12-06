# sonarr

Independent, unverified Arrchive community package. This package is under development; complete-stack qualification is not yet established.

Configuration is stored in its own named volume and included in native MOS configuration backups. Shared media is granted through the private MOS shared-storage PoC, is outside those backups and survives package removal. No indexers, provider memberships, external credentials or media are bundled.

The image is pinned to an immutable digest resolved on 2026-12-04. Package-owned automation uses upstream configuration mechanisms and APIs. An actual runtime privacy review remains pending; no verified-catalog status is claimed.

Reconciliation seeds `Arrchive Storage Saver` from `HD-720p`, `Arrchive Balanced` from `HD-1080p`, and `Arrchive Blu-ray` with only 1080p Blu-ray qualities allowed. New profiles have automatic upgrades off; existing profiles and their local edits are retained. Seerr's selected default applies to new requests. Existing series keep their assigned profiles, and global size, codec, language and HDR rules remain unchanged.
