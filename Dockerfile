# ==============================================================================
# Production Dockerfile for Dark Minimal Portfolio
# ==============================================================================

FROM node:20-alpine AS base

# Install curl for healthcheck
RUN apk add --no-cache curl

WORKDIR /app

# Set production environment
ENV NODE_ENV=production
ENV PORT=3000

# Install dependencies first (leverage Docker layer caching)
COPY package*.json ./
RUN npm ci --omit=dev && npm cache clean --force

# Copy application source
COPY server/ ./server/
COPY public/ ./public/
COPY scripts/ ./scripts/

# Ensure required persistent storage directories exist with write permissions
RUN mkdir -p /app/server/data /app/uploads && \
    chown -R node:node /app

# Run as non-privileged user for security
USER node

# Expose port
EXPOSE 3000

# Container healthcheck probe
HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
  CMD curl -f http://localhost:3000/health || exit 1

# Start server
CMD ["node", "server/server.js"]
