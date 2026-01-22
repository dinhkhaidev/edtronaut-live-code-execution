FROM node:20-alpine

# Install Docker CLI to allow container to manage other containers
RUN apk add --no-cache docker-cli

WORKDIR /app

# Copy package files
COPY package*.json ./
COPY tsconfig.json ./

# Copy Prisma schema first (needed for generate)
COPY prisma ./prisma/
COPY prisma.config.ts ./

# Install dependencies with retry logic and increased timeout
RUN npm config set fetch-retry-maxtimeout 120000 && \
    npm config set fetch-retry-mintimeout 20000 && \
    npm config set fetch-retries 5 && \
    npm ci --prefer-offline --no-audit

# Generate Prisma Client
RUN npx prisma generate

# Copy rest of source code
COPY . .

# Copy and prepare entrypoint script
RUN echo '#!/bin/sh' > /usr/local/bin/docker-entrypoint.sh && \
    echo 'set -e' >> /usr/local/bin/docker-entrypoint.sh && \
    echo 'echo "🔄 Waiting for database..."' >> /usr/local/bin/docker-entrypoint.sh && \
    echo 'sleep 5' >> /usr/local/bin/docker-entrypoint.sh && \
    echo 'echo "🔍 Pushing Prisma schema..."' >> /usr/local/bin/docker-entrypoint.sh && \
    echo 'npx prisma db push --accept-data-loss' >> /usr/local/bin/docker-entrypoint.sh && \
    echo 'echo "✅ Database schema synchronized!"' >> /usr/local/bin/docker-entrypoint.sh && \
    echo 'echo "🚀 Starting application..."' >> /usr/local/bin/docker-entrypoint.sh && \
    echo 'exec "$@"' >> /usr/local/bin/docker-entrypoint.sh && \
    chmod +x /usr/local/bin/docker-entrypoint.sh

# Build TypeScript
RUN npm run build

# Expose port
EXPOSE 3000

# Entrypoint
ENTRYPOINT ["docker-entrypoint.sh"]

# Default command (can be overridden in docker-compose)
CMD ["npm", "start"]
