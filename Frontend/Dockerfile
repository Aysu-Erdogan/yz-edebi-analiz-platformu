# syntax=docker/dockerfile:1
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
# nginx-security-headers.conf: vite.config.ts CSP satırını bu dosyadan okur.
COPY index.html vite.config.ts tsconfig.json nginx-security-headers.conf ./
COPY public ./public
COPY src ./src
RUN npx vite build

FROM nginx:1.27-alpine AS runtime
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY nginx-security-headers.conf /etc/nginx/snippets/security-headers.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
