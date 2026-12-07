FROM --platform=$BUILDPLATFORM node:22-bookworm-slim AS build

WORKDIR /app

COPY package.json package-lock.json ./
COPY apps/admin-web/package.json ./apps/admin-web/package.json
COPY apps/client-web/package.json ./apps/client-web/package.json
COPY apps/mobile/package.json ./apps/mobile/package.json
COPY packages/shared/package.json ./packages/shared/package.json
RUN npm ci

COPY . .

ARG VITE_SUPABASE_URL=
ARG VITE_SUPABASE_PUBLISHABLE_KEY=
ARG VITE_STORE_CONTACT_EMAIL=
ARG VITE_STORE_CONTACT_WHATSAPP=
ENV VITE_SUPABASE_URL=${VITE_SUPABASE_URL}
ENV VITE_SUPABASE_PUBLISHABLE_KEY=${VITE_SUPABASE_PUBLISHABLE_KEY}
ENV VITE_STORE_CONTACT_EMAIL=${VITE_STORE_CONTACT_EMAIL}
ENV VITE_STORE_CONTACT_WHATSAPP=${VITE_STORE_CONTACT_WHATSAPP}

FROM build AS cliente-build
RUN VITE_PORTAL_ID=cliente npm --workspace apps/client-web run build

FROM build AS admin-build
RUN npm run build:admin

FROM nginx:alpine AS cliente
COPY deploy/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=cliente-build /app/apps/client-web/dist/ /usr/share/nginx/html/
EXPOSE 80

FROM nginx:alpine AS admin
COPY deploy/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=admin-build /app/apps/admin-web/dist/ /usr/share/nginx/html/
EXPOSE 80
