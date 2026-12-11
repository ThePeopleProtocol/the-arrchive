#!/bin/bash
set -euo pipefail
umask 027

[[ ${MOS_API_KEY:-} =~ ^[0-9a-f]{32}$ ]] || { echo 'Internal API key is missing or invalid.' >&2; exit 1; }
[[ ${MOS_URL_BASE:-} =~ ^/(movies|series|sources)$ ]] || { echo 'The managed URL base is invalid.' >&2; exit 1; }
mkdir -p /config
if [[ ! -f /config/config.xml ]]; then
  (umask 077; printf '<Config><ApiKey>%s</ApiKey><AuthenticationMethod>Forms</AuthenticationMethod><AuthenticationRequired>Enabled</AuthenticationRequired><AnalyticsEnabled>False</AnalyticsEnabled><UpdateAutomatically>False</UpdateAutomatically><LogLevel>info</LogLevel><LaunchBrowser>False</LaunchBrowser></Config>\n' "$MOS_API_KEY" > /config/config.xml)
else
  stored_key=$(xmlstarlet sel -t -v '/Config/ApiKey' /config/config.xml)
  [[ "$stored_key" == "$MOS_API_KEY" ]] || { echo 'Stored API key differs from the MOS secret. Restore the matching configuration and secret together.' >&2; exit 1; }
fi
if [[ $(xmlstarlet sel -t -v 'count(/Config/UrlBase)' /config/config.xml) == 0 ]]; then
  xmlstarlet ed -L -s /Config -t elem -n UrlBase -v "$MOS_URL_BASE" /config/config.xml
fi
xmlstarlet ed -L -u /Config/AuthenticationMethod -v External -u /Config/UrlBase -v "$MOS_URL_BASE" /config/config.xml
chmod 0600 /config/config.xml
/usr/local/bin/mos-reconcile &
exec /init
