FROM lscr.io/linuxserver/qbittorrent@sha256:bed7ec2b4268d7a904c864440a78c18ecc53e6b7e054413e9d1c99afb8c7f163
COPY entrypoint.sh /usr/local/bin/arrchive-entrypoint
COPY mos-account /usr/local/bin/mos-account
COPY mos-reconcile /usr/local/bin/mos-reconcile
RUN sed -i 's/\r$//' /usr/local/bin/arrchive-entrypoint /usr/local/bin/mos-account /usr/local/bin/mos-reconcile && chmod 0755 /usr/local/bin/arrchive-entrypoint /usr/local/bin/mos-account /usr/local/bin/mos-reconcile
ENTRYPOINT ["/usr/local/bin/arrchive-entrypoint"]
