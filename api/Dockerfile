# API con json-server. El contexto de construcción es la raíz del proyecto.
FROM node:20-alpine
WORKDIR /app

COPY package*.json ./
RUN npm ci --omit=dev

COPY shared ./shared
COPY api ./api

ENV PORT=3000 DB_FILE=/data/db.json
EXPOSE 3000
HEALTHCHECK --interval=10s --timeout=3s CMD wget -qO- http://127.0.0.1:3000/health >/dev/null || exit 1
CMD ["npm", "run", "api"]
