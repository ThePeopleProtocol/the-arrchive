#!/bin/sh
set -eu
case ${PUBLIC_HOST:-} in ''|*[!a-zA-Z0-9.-]*) echo 'The app address is invalid.' >&2; exit 1 ;; esac
case ${PUBLIC_SCHEME:-} in http|https) ;; *) echo 'The app scheme is invalid.' >&2; exit 1 ;; esac
prefix=${PUBLIC_HOST%%.*}
domain=${PUBLIC_HOST#*.}
case $PUBLIC_HOST in
  *.*) export WATCH_HOST="$prefix-watch.$domain" ;;
  *) export WATCH_HOST="$prefix-watch" ;;
esac
export SOURCES_HOST="$prefix-sources.$domain" MOVIES_HOST="$prefix-movies.$domain" SERIES_HOST="$prefix-series.$domain" DOWNLOADS_HOST="$prefix-downloads.$domain"
exec caddy run --config /etc/caddy/Caddyfile --adapter caddyfile
