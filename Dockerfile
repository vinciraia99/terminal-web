FROM node:24-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --omit=optional --ignore-scripts --no-audit --no-fund && npm cache clean --force
COPY *.js ./
COPY public ./public
ENV NODE_ENV=production NODE_OPTIONS=--max-old-space-size=96
USER node
EXPOSE 8098
HEALTHCHECK --interval=60s --timeout=5s --start-period=10s CMD wget -qO- http://127.0.0.1:8098/term/health || exit 1
CMD ["node", "server.js"]
