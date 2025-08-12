FROM node:18-alpine

# Install curl for health checks
RUN apk add --no-cache curl

# Set working directory
WORKDIR /app

# Copy package files
COPY package*.json ./

# Install dependencies
RUN npm install --only=production

# Copy source code
COPY . .

# Create directory for bind mount and ensure proper permissions
RUN mkdir -p /app/data && chown -R node:node /app

# Switch to non-root user
USER node

# Expose port (only used by web server, not data collector)
EXPOSE 5000

# Default command - can be overridden in docker-compose
CMD ["npm", "start"] 