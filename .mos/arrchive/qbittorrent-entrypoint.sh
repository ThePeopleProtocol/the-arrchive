#!/bin/bash
set -euo pipefail
umask 027
[[ ${MOS_API_KEY:-} =~ ^[A-Za-z0-9_-]{28}$ ]] || { echo 'The internal integration key is missing.' >&2; exit 1; }
[[ ${MOS_PUBLIC_HOST:-localhost} =~ ^[A-Za-z0-9.-]+$ ]] || { echo 'The app address is not valid.' >&2; exit 1; }
if [[ -n ${MOS_ROUTE_SUFFIX:-} ]]; then
  MOS_PUBLIC_HOST="${MOS_PUBLIC_HOST%%.*}-${MOS_ROUTE_SUFFIX}.${MOS_PUBLIC_HOST#*.}"
  export MOS_PUBLIC_HOST
fi
mkdir -p /config/qBittorrent
file=/config/qBittorrent/qBittorrent.conf
if [[ ! -f $file ]]; then
  # A random verifier has no known password. The account command sets the owner's
  # password through the API; no temporary browser password is exposed in logs.
  verifier="$(head -c 16 /dev/urandom | base64 | tr -d '\n'):$(head -c 64 /dev/urandom | base64 | tr -d '\n')"
  (umask 077; cat > "$file" <<EOF
[LegalNotice]
Accepted=true
[Preferences]
Connection\UPnP=false
[WebUI]
Address=*
Port=8080
Username=arrchive-setup
Password_PBKDF2="@ByteArray($verifier)"
APIKey=qbt_$MOS_API_KEY
LocalHostAuth=true
AuthSubnetWhitelistEnabled=false
CSRFProtection=true
ClickjackingProtection=true
HostHeaderValidation=true
ServerDomains=qbittorrent;localhost;127.0.0.1;${MOS_PUBLIC_HOST:-localhost}
EOF
  )
fi
/usr/local/bin/mos-reconcile &
exec /init
