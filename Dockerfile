FROM node:22-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev --ignore-scripts
COPY dist ./dist
COPY server.json README.md LICENSE ./
ENV SHOPNEX_URL="https://example.shopnex.ai"
ENV SHOPNEX_API_KEY="sk_placeholder_inspection_token"
ENTRYPOINT ["node", "dist/cli.js"]
