FROM node:24-slim

WORKDIR /app

COPY package*.json ./
COPY scripts ./scripts
RUN npm ci --omit=dev=false

COPY . .
RUN npm run copy-models && npm run build

RUN mkdir -p /app/data /app/uploads/voice /app/uploads/verifications

ENV NODE_ENV=production
ENV PORT=3001
EXPOSE 3001

CMD ["node", "server/index.js"]
