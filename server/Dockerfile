FROM node:20-alpine AS base
WORKDIR /app
RUN addgroup -S appgroup && adduser -S appuser -G appgroup

FROM base AS builder
COPY package*.json ./
RUN npm ci --only=production

FROM base AS production
COPY --from=builder /app/node_modules ./node_modules
COPY . .
RUN mkdir -p data backups logs && \
    chown -R appuser:appgroup /app/data /app/backups /app/logs

USER appuser
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=3s --start-period=30s --retries=3 \
    CMD wget --no-verbose --tries=1 --spider http://localhost:3000/health || exit 1

CMD ["npm", "start"]
