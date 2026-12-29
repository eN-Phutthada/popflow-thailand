# syntax=docker/dockerfile:1.7

FROM node:22-alpine AS base
ENV NEXT_TELEMETRY_DISABLED=1
WORKDIR /app

FROM base AS deps
RUN corepack enable
COPY package.json yarn.lock ./
RUN yarn install --frozen-lockfile

FROM base AS builder
RUN corepack enable
COPY --from=deps /app/node_modules ./node_modules
COPY . .

ARG NEXT_PUBLIC_GEOSERVER_PROXY_PATH=/api/geo
ARG NEXT_PUBLIC_GEOSERVER_WORKSPACE=geonext
ARG NEXT_PUBLIC_BASEMAP_PMTILES_URL=/tiles/basemap.pmtiles
ARG NEXT_PUBLIC_SATELLITE_TILE_URL=
ARG NEXT_PUBLIC_SATELLITE_ATTRIBUTION=
ARG NEXT_PUBLIC_LABELS_TILE_URL=

ENV NODE_ENV=production
ENV NEXT_PUBLIC_GEOSERVER_PROXY_PATH=$NEXT_PUBLIC_GEOSERVER_PROXY_PATH
ENV NEXT_PUBLIC_GEOSERVER_WORKSPACE=$NEXT_PUBLIC_GEOSERVER_WORKSPACE
ENV NEXT_PUBLIC_BASEMAP_PMTILES_URL=$NEXT_PUBLIC_BASEMAP_PMTILES_URL
ENV NEXT_PUBLIC_SATELLITE_TILE_URL=$NEXT_PUBLIC_SATELLITE_TILE_URL
ENV NEXT_PUBLIC_SATELLITE_ATTRIBUTION=$NEXT_PUBLIC_SATELLITE_ATTRIBUTION
ENV NEXT_PUBLIC_LABELS_TILE_URL=$NEXT_PUBLIC_LABELS_TILE_URL

RUN yarn build

FROM base AS runner
ENV NODE_ENV=production
ENV PORT=3000
ENV HOSTNAME=0.0.0.0

RUN addgroup --system --gid 1001 nodejs \
  && adduser --system --uid 1001 nextjs

COPY --from=builder --chown=nextjs:nodejs /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static

USER nextjs
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/api/health').then((r)=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "server.js"]
