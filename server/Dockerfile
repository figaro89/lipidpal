FROM node:24.21.0-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY src ./src
COPY prompts ./prompts
COPY public ./public
USER node
ENV HOST=0.0.0.0 PORT=4320
CMD ["node", "--disable-warning=ExperimentalWarning", "src/main.ts"]
