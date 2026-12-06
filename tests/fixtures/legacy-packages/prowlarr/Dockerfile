# LinuxServer stable Prowlarr 3.1.0.5799-ls171, resolved 2026-12-04.
FROM lscr.io/linuxserver/prowlarr@sha256:5411875d60114c4cedeb0a681b531da790b22e1901d7b15563a742dccea6e628

COPY entrypoint.sh /usr/local/bin/arrchive-entrypoint
COPY mos-account /usr/local/bin/mos-account
COPY mos-reconcile /usr/local/bin/mos-reconcile
RUN sed -i 's/\r$//' /usr/local/bin/arrchive-entrypoint /usr/local/bin/mos-account /usr/local/bin/mos-reconcile && chmod 0755 /usr/local/bin/arrchive-entrypoint /usr/local/bin/mos-account /usr/local/bin/mos-reconcile
ENTRYPOINT ["/usr/local/bin/arrchive-entrypoint"]
