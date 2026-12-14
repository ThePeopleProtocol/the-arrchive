#!/bin/sh
set -eu
plugin=/config/plugins/SSO-Authentication_1.12.26.0
mkdir -p "$plugin"
cp /opt/project-sso/* "$plugin/"
# POSIX shells drop inherited environment names containing dots.
exec env 'JELLYFIN_Serilog__MinimumLevel__Override__Emby.Server.Implementations.Session.SessionManager=Warning' /jellyfin/jellyfin "$@"
