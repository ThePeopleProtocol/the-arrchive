#!/bin/sh
set -eu
umask 027
mkdir -p /config
if [ ! -f /config/unpackerr.conf ]; then
  cp /opt/project-unpackerr.conf /config/unpackerr.conf
fi
exec /unpackerr --config=/config/unpackerr.conf
