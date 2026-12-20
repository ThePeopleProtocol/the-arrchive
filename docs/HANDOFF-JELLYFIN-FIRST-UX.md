# Design brief for Astra 6.3 | Jellyfin-first Arrchive

## Experience to design

Design Arrchive around a single everyday destination. People open Jellyfin to
browse, request, and watch movies and series. Discovery and requests already
work inside Jellyfin through Jellyfin Enhanced and Seerr. The owner has tested
that experience and wants to keep it. Arrchive handles sign-in, first-run setup,
and occasional settings. Seerr, Radarr, Sonarr, Prowlarr, and the downloader
can sit under advanced settings for the owner.

The target is the rhythm of a streaming service. After setup, the owner should
land directly in Jellyfin, with a clear way to get back to Arrchive settings
from inside Jellyfin. Use the existing Jellyfin web experience as the context
for that entry point. Netflix is a reference for how often users should need
to leave the streaming experience.

## Flows to show

1. **First visit from MOS.** Start with a simple Arrchive sign-in screen whose
   primary action is **Sign in with My Own Suite**. Show the difference
   between someone with an active MOS session and someone who has to renew it.
   Include a quiet way to sign in with the owner's Arrchive credentials when
   MOS sign-in is unavailable or hasn't been enabled.
2. **First-run onboarding.** Start from the state MOS has already prepared.
   The drive and administrator account are selected during MOS installation,
   so surface a check or recovery action only when they need attention.
   Design the steps around reviewing authorised download sources, selecting
   request quality, and getting to Jellyfin. Show a partial source setup with
   a clear retry and an indication of what still works. Show where the owner
   resumes if they leave midway. Include an empty-library landing with a
   clear path to **Discover**.
3. **Returning owner.** An onboarded owner who opens Arrchive and completes
   MOS sign-in lands directly in Jellyfin. Design session renewal so they can
   return to their previous destination where possible. Show a short loading
   state and a recovery screen for an unavailable Jellyfin server or a failed
   sign-in. Account for re-entry to settings as an explicit destination so
   the returning-owner redirect cannot bounce them out of settings.
4. **Settings round trip.** Show an owner accessing **Arrchive settings**
   from inside Jellyfin and returning to Jellyfin after making a change.
   Explore an account-menu entry and a quieter header entry, then recommend
   one on desktop and mobile. In Arrchive, group source management and
   quality under everyday settings. Place device setup, Quick Connect, and
   direct links to Seerr and the other tools where an owner can find them
   when needed. Use the same setup controls when the owner revisits an
   onboarding step.
5. **Household viewing.** Show the entry path for someone using their own
   Jellyfin account. Keep owner settings out of that viewer's navigation.
   Treat native TV and mobile clients as a separate entry path using their
   existing Jellyfin sign-in or Quick Connect. The custom navigation shown
   in this brief is for Jellyfin Web.

## Current product constraints

- MOS sign-in is currently opt-in and links the MOS owner to an existing
  Jellyfin administrator. Household viewers keep individual Jellyfin
  credentials. The brief does not assume household MOS SSO.
- Arrchive and Jellyfin have separate sessions. A valid MOS session makes
  the owner flow easier, but the design should account for either app needing
  to renew its session and for a failed handoff.
- Seerr handles the request catalog, approvals, and availability behind
  Jellyfin's **Discover** and requests views. Retain the existing discovery
  entry and request status. The standalone Seerr UI belongs with advanced
  tools.
- Source setup can succeed for some trackers and fail for others. A
  downloaded title becomes playable after import and Jellyfin indexing.
  Seerr then updates its availability. Keep these distinctions in state
  labels if the mockups surface them.
- Treat onboarding completion as setup state on the Arrchive installation.
  The design should make clear which steps block playback, which affect
  discovery or requests, and which an owner can defer.

## Deliverables

- A clickable prototype or linked set of annotated mockups covering the
  first run, returning sign-in, and Jellyfin-to-settings round trip.
- Desktop and narrow-mobile layouts for sign-in, at least one onboarding
  step, Arrchive settings, and the Jellyfin navigation entry.
- A flow map with entry points, redirects, owner and household visibility,
  session renewal, partial failure, and how the user returns to Jellyfin.
- A short recommendation for the Jellyfin settings entry, the minimum
  onboarding steps, and the destination after completion. Flag open UX or
  implementation questions so the owner can review the design before any
  refactor.

Use the [Arrchive package reference](../.mos/arrchive/README.md) for current
account and setup behavior. The [0.4.7 preview](https://github.com/ThePeopleProtocol/the-arrchive/tree/v0.4.7)
is the working reference for discovery inside Jellyfin. The design deliverable
is for review before implementation.
