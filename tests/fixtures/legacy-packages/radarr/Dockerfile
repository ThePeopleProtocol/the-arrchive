FROM lscr.io/linuxserver/radarr@sha256:77dff080a4596fc5d13ed3af0753aa34747d7b600b8d7b831b6f5bb9e1cbeb9b
COPY entrypoint.sh /usr/local/bin/arrchive-entrypoint
COPY mos-account /usr/local/bin/mos-account
COPY mos-reconcile /usr/local/bin/mos-reconcile
RUN sed -i 's/\r$//' /usr/local/bin/arrchive-entrypoint /usr/local/bin/mos-account /usr/local/bin/mos-reconcile && chmod 0755 /usr/local/bin/arrchive-entrypoint /usr/local/bin/mos-account /usr/local/bin/mos-reconcile
ENTRYPOINT ["/usr/local/bin/arrchive-entrypoint"]
