#!/bin/bash

# Music Analytics - Docker Deployment Script
set -e

echo "🎵 Music Analytics - Docker Deployment"
echo "======================================"

# Check if Docker and Docker Compose are installed
if ! command -v docker &> /dev/null; then
    echo "❌ Docker is not installed. Please install Docker first."
    exit 1
fi

if ! command -v docker-compose &> /dev/null; then
    echo "❌ Docker Compose is not installed. Please install Docker Compose first."
    exit 1
fi

# Check if .env file exists
if [ ! -f .env ]; then
    echo "⚠️  .env file not found. Creating from template..."
    cat > .env << EOF
# Spotify Application Credentials
# Get these from https://developer.spotify.com/dashboard
SPOTIFY_CLIENT_ID=your_spotify_client_id_here
SPOTIFY_CLIENT_SECRET=your_spotify_client_secret_here

# OAuth Redirect URI
# Should match what you set in your Spotify app settings
REDIRECT_URI=http://localhost:5000/callback

# Frontend URL (for CORS)
FRONTEND_URI=http://localhost:3000

# Database location (Docker will handle this)
DATABASE_PATH=/app/data/listening_history.db
EOF
    echo "📝 Please edit the .env file with your Spotify credentials before continuing."
    echo "   You can get these from: https://developer.spotify.com/dashboard"
    echo ""
    echo "   Then run this script again: ./deploy.sh"
    exit 0
fi

# Check if Spotify credentials are set
if grep -q "your_spotify_client_id_here" .env; then
    echo "❌ Please update your Spotify credentials in the .env file"
    echo "   Edit .env and replace the placeholder values with your actual Spotify app credentials"
    exit 1
fi

echo "✅ Environment file found and configured"

# Parse command line arguments
ACTION=${1:-up}

case $ACTION in
    "up"|"start")
        echo "🚀 Starting Music Analytics services..."
        docker-compose up -d
        echo ""
        echo "⏳ Waiting for services to start..."
        sleep 10
        ;;
    
    "down"|"stop")
        echo "🛑 Stopping Music Analytics services..."
        docker-compose down
        echo "✅ Services stopped"
        exit 0
        ;;
    
    "restart")
        echo "🔄 Restarting Music Analytics services..."
        docker-compose down
        docker-compose up -d
        echo ""
        echo "⏳ Waiting for services to restart..."
        sleep 10
        ;;
    
    "build")
        echo "🔨 Rebuilding Music Analytics services..."
        docker-compose build --no-cache
        docker-compose up -d
        echo ""
        echo "⏳ Waiting for rebuilt services to start..."
        sleep 10
        ;;
    
    "logs")
        echo "📋 Viewing service logs..."
        docker-compose logs -f
        exit 0
        ;;
    
    "status")
        echo "📊 Service status:"
        docker-compose ps
        exit 0
        ;;
    
    *)
        echo "Usage: $0 [up|down|restart|build|logs|status]"
        echo ""
        echo "Commands:"
        echo "  up/start  - Start all services (default)"
        echo "  down/stop - Stop all services"
        echo "  restart   - Restart all services"
        echo "  build     - Rebuild and start services"
        echo "  logs      - View service logs"
        echo "  status    - Show service status"
        exit 1
        ;;
esac

# Check service health
echo "🏥 Checking service health..."

# Wait for backend to be ready
max_attempts=30
attempt=0
while [ $attempt -lt $max_attempts ]; do
    if curl -s http://localhost:5000/health > /dev/null 2>&1; then
        echo "✅ Backend service is healthy"
        break
    fi
    echo "⏳ Waiting for backend service... (attempt $((attempt + 1))/$max_attempts)"
    sleep 2
    attempt=$((attempt + 1))
done

if [ $attempt -eq $max_attempts ]; then
    echo "❌ Backend service failed to start properly"
    echo "📋 Check logs with: docker-compose logs backend-web"
    exit 1
fi

# Check if frontend is responding
if curl -s http://localhost:3000 > /dev/null 2>&1; then
    echo "✅ Frontend service is healthy"
else
    echo "⚠️  Frontend service may still be starting..."
fi

# Check webscraper service
if docker-compose ps webscraper | grep -q "Up"; then
    echo "✅ Webscraper service is running"
else
    echo "⚠️  Webscraper service may have issues - check logs with: docker-compose logs webscraper"
fi

echo ""
echo "🎉 Deployment complete!"
echo ""
echo "🌐 Access your application:"
echo "   Frontend:  http://localhost:3000"
echo "   Backend:   http://localhost:5000"
echo "   Health:    http://localhost:5000/health"
echo ""
echo "📋 Useful commands:"
echo "   View logs:     docker-compose logs -f"
echo "   Check status:  docker-compose ps"
echo "   Stop services: docker-compose down"
echo ""
echo "🔧 Next steps:"
echo "   1. Open http://localhost:3000 in your browser"
echo "   2. Click 'Login with Spotify' to authenticate"
echo "   3. Start playing music on Spotify"
echo "   4. Data will be collected automatically every hour"
echo "   5. Check out the Ski Resort Conditions dashboard (3rd tile)"
echo ""
echo "🎿 Webscraper Features:"
echo "   - Automatic ski resort data collection every 2 hours"
echo "   - Manual data refresh available in the UI"
echo "   - Currently supports Valle Nevado (Chile)" 