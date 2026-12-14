#!/bin/sh
set -eu
plugin=/config/plugins/SSO-Authentication_1.12.26.0
mkdir -p "$plugin"
cp /opt/project-sso/* "$plugin/"
exec /jellyfin/jellyfin "$@"
