#!/bin/bash
# Script to initialize Prisma schema in Docker container

set -e

echo "🔄 Waiting for database to be ready..."
sleep 5

echo "🔍 Running Prisma db push..."
npx prisma db push --accept-data-loss

echo "✅ Database schema initialized!"

echo "🚀 Starting application..."
exec "$@"
