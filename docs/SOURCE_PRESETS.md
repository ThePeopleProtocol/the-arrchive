# Public source presets

Source setup is opt-in and administrator-only. Nothing is added on installation,
update or startup. Both presets extend the existing configuration; retrying skips
providers that already exist, including disabled ones. Existing settings are never
overwritten. The selected preset is mostly TV/anime and has limited general movie
coverage. Neither preset certifies privacy, moderation, file safety or rights.

| Preset | Providers |
| --- | --- |
| Selected public sources | showRSS, Internet Archive, SubsPlease, Anime Tosho, Nyaa.si |
| Additional public sources | YTS, EZTV, 1337x |

The provider explanations are visible before either button is pressed. Manual
Prowlarr management remains available for public and private sources. TPB,
TorrentGalaxy replacements, adult-focused services and unverified clones are not
automatically included. This does not claim that every submission on the included
services has been vetted.

## Mechanism and limits

`source-setup.cjs` holds provider IDs, descriptions and reviewed primary addresses.
It fetches Prowlarr's live schemas and application profiles, tests an unsaved
configuration, saves passing sources only, and requests native application sync.
The existing readiness status independently checks movie/series search availability.
It does not interpret an accepted sync command as successful application setup.
Only Prowlarr's normal APIs are used. There is no CAPTCHA solver, proxy discovery,
TLS bypass or network reconfiguration. Currently only one reviewed primary address
is tried per provider; upstream third-party mirror lists are not tried automatically.

Native secondary API hosts are pinned for Anime Tosho (`feed.animetosho.net`) and
YTS (`movies-api.accel.li`). Unexpected changes stop that provider for manual review.
These are dependencies of the current native definitions, not privacy assurances.
Nyaa uses the English-translated anime category and its own Trusted only filter;
this designation belongs to that provider and does not guarantee safety.

One bounded background job runs at a time. Individual API calls time out, failures
do not block later providers, and only fixed status strings reach the browser.
Jobs recheck the initiating session, revocation epoch and live Jellyfin administrator
policy before source writes and sync. Logout or password reset stops further work;
already saved sources remain. A request already accepted by Prowlarr cannot be
retroactively cancelled. Restarting the hub loses progress/results, but retrying
discovers saved providers rather than adding them again.

## Reputation evidence reviewed

Evidence informs cautious descriptions, not an operator endorsement or an audit:

- [Nyaa rules](https://nyaa.si/rules), [showRSS help](https://showrss.info/help),
  [Anime Tosho information](https://animetosho.org/about).
- [Historical YTS data-disclosure reporting](https://torrentfreak.com/yts-torrent-giant-is-part-of-a-bizarre-brand-new-anti-piracy-scheme-200823/).
- [Historical EZTV takeover reporting](https://torrentfreak.com/take-over-new-eztv-domain-name-150425/).
- [Community reports about 1337x uploads](https://www.reddit.com/r/CrackWatch/comments/15ixqel/warning_1337_no_longer_safe_baldurs_gate_3/).

Historical events and community reports do not establish current operator conduct
or the safety of every file. Domain ownership, definitions and availability change.
Review this small policy list when updating the package.

## Verification

`tests/source_setup.test.cjs` exercises failure isolation, retries, existing-source
preservation, duplicate avoidance, concurrent jobs, revocation and host changes.
The isolated lab workflow runs the same orchestration against real Prowlarr with
a private Torznab fixture, then follows generated media through download/import.
`tests/lab/source_preflight.cjs` tests public sources without saving or syncing any. Run it on a disposable MOS installation with `ARRCHIVE_NATIVE_SINGLE_PACKAGE` set to the installed Arrchive package ID.
The native browser test checks preset visibility and authorization without pressing
the buttons on the owner's installed stack.
