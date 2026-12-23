# Serves app/dist, built before by `bun run deploy --build-only`, with the site rules of the VPS.
# Context: the repository root.
FROM caddy:2.11-alpine AS files
COPY app/dist /dist
COPY deploy/city.caddy /city.caddy
# The map and the art library are most of the size and change rarely: each gets a layer of its own
# below, so a release of the game alone uploads only a few megabytes.
RUN mkdir -p /map /art \
 && mv /dist/okhtyrka /map/okhtyrka \
 && mv /dist/assets/okh-nb3 /art/okh-nb3 \
 && sed -i 's/^city\.lyshenko\.com {$/:8080 {/' /city.caddy \
 && grep -q '^:8080 {$' /city.caddy

FROM caddy:2.11-alpine
COPY --from=files /art/okh-nb3 /srv/city/current/assets/okh-nb3
COPY --from=files /map/okhtyrka /srv/city/current/okhtyrka
COPY --from=files /dist /srv/city/current
COPY --from=files /city.caddy /etc/caddy/city.caddy
COPY deploy/fly/Caddyfile /etc/caddy/Caddyfile
RUN caddy validate --config /etc/caddy/Caddyfile
