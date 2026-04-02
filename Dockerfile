FROM node:22-bookworm-slim

# Optional deps of `websocket` (bufferutil, utf-8-validate) compile with node-gyp; slim image has no Python/build tools by default.
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY delete-private-incoming.mjs ./

USER node

CMD ["node", "delete-private-incoming.mjs"]
