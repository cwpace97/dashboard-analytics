# Music Analytics - Docker Deployment Guide

This guide explains how to deploy the Music Analytics application using Docker Compose for a production-ready setup.

## 🏗️ Architecture

The application consists of 3 separate containers:

1. **Frontend** (`music-analytics-frontend`)
   - Nginx serving React build
   - Proxies API calls to backend
   - Port: 3000 → 80

2. **Backend Web Server** (`music-analytics-backend-web`)
   - Node.js API server
   - Handles authentication & database queries
   - Port: 5000

3. **Data Collector** (`music-analytics-data-collector`)
   - Background service collecting Spotify data
   - Runs hourly collection tasks
   - No exposed ports

## 🚀 Quick Start

### 1. Clone and Setup Environment

```bash
git clone <your-repo>
cd projects

# Copy environment template (you'll need to create this manually)
cp .env.example .env

# Edit with your Spotify credentials
nano .env
```

### 2. Configure Environment Variables

Create a `.env` file in the project root:

```env
# Spotify Application Credentials
SPOTIFY_CLIENT_ID=your_spotify_client_id_here
SPOTIFY_CLIENT_SECRET=your_spotify_client_secret_here

# OAuth Redirect URI
REDIRECT_URI=http://localhost:5000/callback

# Frontend URL (for CORS)
FRONTEND_URI=http://localhost:3000
```

### 3. Deploy with Docker Compose

```bash
# Build and start all services
docker-compose up -d

# View logs
docker-compose logs -f

# Check status
docker-compose ps
```

### 4. Access the Application

- **Frontend**: http://localhost:3000
- **Backend API**: http://localhost:5000
- **Health Check**: http://localhost:5000/health

## 🔧 Service Details

### Frontend Service
```yaml
frontend:
  build: ./frontend
  ports: ["3000:80"]
  depends_on: [backend-web]
```

- Multi-stage build: Node.js build → Nginx serve
- Nginx proxies `/api/*`, `/login`, `/callback` to backend
- Serves optimized React production build

### Backend Web Server
```yaml
backend-web:
  build: ./backend
  ports: ["5000:5000"]
  volumes: ["shared-data:/app/data"]
  healthcheck: # Health monitoring
```

- Handles Spotify OAuth flow
- Serves database API endpoints
- Shares database volume with data collector
- Health check on `/health` endpoint

### Data Collector Service
```yaml
data-collector:
  build: ./backend
  command: ["npm", "run", "data-collector"]
  volumes: ["shared-data:/app/data"]
  depends_on: backend-web (healthy)
```

- Runs `npm run data-collector` instead of web server
- Triggers collection every hour via backend API
- Shares database volume with web server
- Waits for backend health check before starting

## 📁 Shared Resources

### Database Volume
```yaml
volumes:
  shared-data:
    driver: local
```

- SQLite database stored in Docker volume
- Shared between backend-web and data-collector
- Persists data across container restarts
- Located at `/app/data/listening_history.db` in containers

### Network
```yaml
networks:
  music-analytics-network:
    driver: bridge
```

- Internal bridge network for container communication
- Services can reach each other by service name
- Frontend → `backend-web:5000`
- Data Collector → `backend-web:5000`

## 🛠️ Development vs Production

### Development Mode
```bash
# Run individual services locally (as before)
cd backend && npm run dev
cd backend && npm run data-collector-dev  
cd frontend && npm start
```

### Production Mode
```bash
# Docker Compose deployment
docker-compose up -d

# View production logs
docker-compose logs -f

# Scale services if needed
docker-compose up -d --scale data-collector=1
```

## 📊 Monitoring & Maintenance

### Health Checks
```bash
# Check all services
docker-compose ps

# Test backend health
curl http://localhost:5000/health

# View specific service logs
docker-compose logs backend-web
docker-compose logs data-collector
docker-compose logs frontend
```

### Database Access
```bash
# Access database in container
docker-compose exec backend-web sh
sqlite3 /app/data/listening_history.db

# Or backup database
docker-compose exec backend-web cat /app/data/listening_history.db > backup.db
```

### Updates & Rebuilds
```bash
# Pull latest code and rebuild
git pull
docker-compose build --no-cache
docker-compose up -d

# Or specific service
docker-compose build frontend
docker-compose up -d frontend
```

## 🔒 Security Considerations

### Environment Variables
- Never commit `.env` file to version control
- Use Docker secrets in production
- Rotate Spotify credentials regularly

### Network Security
- Backend services not exposed to host network
- Only frontend (port 3000) and backend API (port 5000) exposed
- Internal communication via bridge network

### Container Security
- Non-root user in backend containers
- Read-only root filesystem where possible
- Minimal Alpine Linux base images

## 🐛 Troubleshooting

### Common Issues

1. **"Connection refused" errors**
   ```bash
   # Check if all services are running
   docker-compose ps
   
   # Check network connectivity
   docker-compose exec frontend ping backend-web
   ```

2. **Database permission errors**
   ```bash
   # Check volume permissions
   docker-compose exec backend-web ls -la /app/data/
   
   # Recreate with proper permissions
   docker-compose down -v
   docker-compose up -d
   ```

3. **Build failures**
   ```bash
   # Clean rebuild
   docker-compose down
   docker-compose build --no-cache
   docker-compose up -d
   ```

### Log Analysis
```bash
# All services
docker-compose logs --tail=100 -f

# Specific service with timestamps
docker-compose logs -t backend-web

# Filter for errors
docker-compose logs | grep ERROR
```

## 🚀 Production Deployment

For production deployment, consider:

1. **Use production-grade database** (PostgreSQL)
2. **Add SSL/TLS termination** (nginx proxy, Let's Encrypt)
3. **Use Docker secrets** for sensitive data
4. **Set up monitoring** (Prometheus, Grafana)
5. **Configure log aggregation** (ELK stack)
6. **Use orchestration** (Docker Swarm, Kubernetes)

### Example Production Override
```yaml
# docker-compose.prod.yml
version: '3.8'
services:
  frontend:
    restart: always
  backend-web:
    restart: always
    environment:
      - NODE_ENV=production
      - FRONTEND_URI=https://yourdomain.com
  data-collector:
    restart: always
```

```bash
# Deploy with production overrides
docker-compose -f docker-compose.yml -f docker-compose.prod.yml up -d
``` 