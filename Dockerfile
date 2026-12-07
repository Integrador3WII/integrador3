FROM --platform=$BUILDPLATFORM node:22-alpine AS build

WORKDIR /app

# Install workspace dependencies before copying the source for better layer caching.
COPY package.json package-lock.json ./
COPY apps/admin-web/package.json ./apps/admin-web/package.json
COPY apps/client-web/package.json ./apps/client-web/package.json
COPY apps/mobile/package.json ./apps/mobile/package.json
COPY packages/shared/package.json ./packages/shared/package.json
RUN npm ci

COPY . .

# Vite embeds these public configuration values into the browser bundle at build time.
ARG VITE_SUPABASE_URL=
ARG VITE_SUPABASE_PUBLISHABLE_KEY=
ARG VITE_SUPABASE_ANON_KEY=
ENV VITE_SUPABASE_URL=${VITE_SUPABASE_URL}
ENV VITE_SUPABASE_PUBLISHABLE_KEY=${VITE_SUPABASE_PUBLISHABLE_KEY}
ENV VITE_SUPABASE_ANON_KEY=${VITE_SUPABASE_ANON_KEY}

ARG VITE_STORE_CONTACT_EMAIL=
ARG VITE_STORE_CONTACT_WHATSAPP=
RUN npm run build:admin
RUN VITE_PORTAL_ID=client npm --workspace apps/client-web run build -- --base=/clientes/
RUN VITE_PORTAL_ID=workshop npm --workspace apps/mobile run build -- --base=/taller/

FROM nginx:alpine
COPY deploy/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/apps/admin-web/dist/ /usr/share/nginx/html/
COPY --from=build /app/apps/client-web/dist/ /usr/share/nginx/html/clientes/
COPY --from=build /app/apps/mobile/dist/ /usr/share/nginx/html/taller/
EXPOSE 80

