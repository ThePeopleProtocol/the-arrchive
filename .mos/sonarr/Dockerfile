FROM lscr.io/linuxserver/sonarr@sha256:5c943771636f8f13b833efc0eae81b9373737435a262503a29157842c052ed0b
COPY entrypoint.sh /usr/local/bin/arrchive-entrypoint
COPY mos-account /usr/local/bin/mos-account
COPY mos-reconcile /usr/local/bin/mos-reconcile
RUN sed -i 's/\r$//' /usr/local/bin/arrchive-entrypoint /usr/local/bin/mos-account /usr/local/bin/mos-reconcile && chmod 0755 /usr/local/bin/arrchive-entrypoint /usr/local/bin/mos-account /usr/local/bin/mos-reconcile
ENTRYPOINT ["/usr/local/bin/arrchive-entrypoint"]
