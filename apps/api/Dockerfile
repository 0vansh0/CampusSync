FROM node:24.22.3-bookworm-slim AS dependencies
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/api/package.json ./apps/api/package.json
COPY apps/web/package.json ./apps/web/package.json
COPY packages/shared/package.json ./packages/shared/package.json
COPY packages/validation/package.json ./packages/validation/package.json
COPY apps/api/prisma/schema.prisma ./apps/api/prisma/schema.prisma
RUN npm ci --include=dev

FROM dependencies AS build
COPY . .
ENV NODE_ENV=production
RUN npm run db:generate && npm run build --workspace=@campussync/api

# This target is intentionally isolated from the runtime target: Prisma CLI is
# a build/deployment tool and is not copied into the API runtime image.
FROM build AS migrate
USER node
CMD ["npm", "run", "db:migrate"]

FROM build AS production-dependencies
RUN npm prune --omit=dev

FROM node:24.22.3-bookworm-slim AS runtime
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3001 NODE_OPTIONS=--enable-source-maps
WORKDIR /app
COPY --from=production-dependencies --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/package.json ./package.json
COPY --from=build --chown=node:node /app/apps/api/package.json ./apps/api/package.json
COPY --from=build --chown=node:node /app/apps/api/dist ./apps/api/dist
COPY --from=build --chown=node:node /app/apps/api/prisma/schema.prisma ./apps/api/prisma/schema.prisma
COPY --from=build --chown=node:node /app/apps/api/prisma/migrations ./apps/api/prisma/migrations
COPY --from=build --chown=node:node /app/packages/validation/package.json ./packages/validation/package.json
COPY --from=build --chown=node:node /app/packages/validation/index.js ./packages/validation/index.js
COPY --from=build --chown=node:node /app/packages/validation/index.d.ts ./packages/validation/index.d.ts
RUN mkdir -p /app/var/private/support-attachments && chown -R node:node /app/var
USER node
EXPOSE 3001
HEALTHCHECK --interval=10s --timeout=3s --start-period=45s --retries=5 CMD ["node", "-e", "fetch('http://127.0.0.1:3001/api/health/ready').then(r=>{if(!r.ok)process.exit(1)}).catch(()=>process.exit(1))"]
CMD ["node", "apps/api/dist/server.js"]
