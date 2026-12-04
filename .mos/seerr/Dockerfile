FROM ghcr.io/seerr-team/seerr@sha256:aadee014b40e28cf9aa4928bc9d1183a6eb08f8c44d543cddc9efdcb16549be2
COPY mos-account /app/mos-account.cjs
USER root
RUN chmod 0644 /app/mos-account.cjs && printf '#!/bin/sh\nexec node /app/mos-account.cjs\n' > /usr/local/bin/mos-account && chmod 0755 /usr/local/bin/mos-account
USER node:node
