#!/bin/sh
set -eu
plugin=/config/plugins/OIDC-Login_0.2.1.0
mkdir -p "$plugin"
cp /opt/project-sso/* "$plugin/"
enhanced=/config/plugins/Jellyfin-Enhanced_12.19.0.0
mkdir -p "$enhanced"
cp -R /opt/project-enhanced/. "$enhanced/"
# POSIX shells drop inherited environment names containing dots.
exec env 'JELLYFIN_Serilog__MinimumLevel__Override__Emby.Server.Implementations.Session.SessionManager=Warning' /jellyfin/jellyfin "$@"
