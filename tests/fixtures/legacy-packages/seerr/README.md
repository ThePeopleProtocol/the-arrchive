# seerr

Independent, unverified Arrchive community package. This package is under development; complete-stack qualification is not yet established.

Configuration is stored in its own named volume and included in native MOS configuration backups. Shared media is granted through the private MOS shared-storage PoC, is outside those backups and survives package removal. No indexers, provider memberships, external credentials or media are bundled.

The image is pinned to an immutable digest resolved on 2026-12-04. Package-owned automation uses upstream configuration mechanisms and APIs. An actual runtime privacy review remains pending; no verified-catalog status is claimed.

`mediaPreset` is a non-secret start setting projected as `MOS_MEDIA_PRESET`: `saver`, `balanced` (default), or `bluray`. Package-owned API reconciliation selects the corresponding Arrchive profile on both managed request servers. The pack can review and apply a changed value to the installed package without resetting its account. These managed server defaults follow MOS; change the pack preference rather than editing those defaults in Seerr. Existing movie/series profile assignments are not changed. Managers must be updated to recipes that seed all three profiles before selecting a newly added preset.
