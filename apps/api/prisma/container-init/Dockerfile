FROM postgres:16.16-bookworm
COPY --chmod=0555 apps/api/prisma/container-init/create-roles.sh /docker-entrypoint-initdb.d/10-create-roles.sh
