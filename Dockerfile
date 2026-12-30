# One image: the API, which also serves the built React site.
FROM docker.io/library/node:24-slim AS frontend
WORKDIR /build/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

FROM docker.io/library/node:24-slim AS backend
WORKDIR /build/backend
COPY backend/package.json backend/package-lock.json ./
RUN npm ci
COPY backend/ ./
RUN npm run build && npm prune --omit=dev

FROM docker.io/library/node:24-slim
ENV NODE_ENV=production PORT=3000 SITE_DIRECTORY=/app/public
WORKDIR /app
COPY --from=backend /build/backend/package.json ./
COPY --from=backend /build/backend/node_modules ./node_modules
COPY --from=backend /build/backend/dist ./dist
COPY --from=frontend /build/frontend/dist ./public
USER node
EXPOSE 3000
# To apply migrations instead: node dist/Commands/migrate.js
CMD ["node", "dist/run.js"]
