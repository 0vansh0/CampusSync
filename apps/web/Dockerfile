FROM node:24.22.3-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/api/package.json ./apps/api/package.json
COPY apps/web/package.json ./apps/web/package.json
COPY packages/shared/package.json ./packages/shared/package.json
COPY packages/validation/package.json ./packages/validation/package.json
COPY apps/api/prisma/schema.prisma ./apps/api/prisma/schema.prisma
RUN npm ci --include=dev
COPY . .
ENV NODE_ENV=production
RUN npm run build --workspace=@campussync/web

FROM nginxinc/nginx-unprivileged:1.28.0-alpine3.22 AS runtime
COPY apps/web/nginx/default.conf /etc/nginx/conf.d/default.conf
COPY apps/web/nginx/campussync-api-proxy.conf /etc/nginx/snippets/campussync-api-proxy.conf
COPY apps/web/nginx/campussync-socket-proxy.conf /etc/nginx/snippets/campussync-socket-proxy.conf
COPY apps/web/nginx/campussync-security-headers.conf /etc/nginx/snippets/campussync-security-headers.conf
COPY apps/web/nginx/campussync-hsts.conf /etc/nginx/snippets/campussync-hsts.conf
COPY --from=build /app/apps/web/dist /usr/share/nginx/html
EXPOSE 8080
HEALTHCHECK --interval=10s --timeout=3s --start-period=10s --retries=5 CMD ["/bin/sh", "-c", "wget -q -O /dev/null http://127.0.0.1:8080/healthz"]
