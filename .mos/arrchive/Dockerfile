FROM ghcr.io/seerr-team/seerr@sha256:aadee014b40e28cf9aa4928bc9d1183a6eb08f8c44d543cddc9efdcb16549be2
USER root
COPY package.json package-lock.json /arrchive/
RUN cd /arrchive && npm ci --omit=dev --ignore-scripts && npm cache clean --force
COPY runtime.cjs server.cjs account.cjs admin-session.cjs source-setup.cjs oidc.cjs jellyfin-oidc.cjs jellyfin-theme.cjs jellyfin-theme.css onboarding.cjs navigation.js web.html web.js web.css icon.svg /arrchive/
COPY brand/ /arrchive/brand/
RUN chmod 0755 /arrchive && find /arrchive -type f -exec chmod 0644 {} + && printf '#!/bin/sh\nexec node /arrchive/account.cjs\n' > /usr/local/bin/mos-account && chmod 0755 /usr/local/bin/mos-account && mkdir -p /app/config && chown node:node /app/config
USER node:node
ENTRYPOINT ["node", "/arrchive/server.cjs"]
