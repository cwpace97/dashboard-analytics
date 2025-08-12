# Personal Analytics Dashboard

A comprehensive personal analytics dashboard that connects to multiple data sources to track your digital activities, provide detailed statistics, and display beautiful visualizations of your personal data.

## Supported Data Sources

- **Spotify**: Complete music analytics with listening history, top tracks, artists, and activity patterns
- **Strava**: Workout analytics with activity tracking, performance metrics, and training insights
- **More Coming Soon**: Extensible architecture designed for additional data source integrations

## Features

### Spotify Analytics
- **Real-time Music Analytics**: Track play counts, listening time, and music discovery
- **Visual Heatmaps**: GitHub-style activity heatmaps for your listening patterns  
- **Top Charts**: Your actual top tracks and artists based on real play data
- **Live Ticker**: Full-width scrolling display of recently played tracks

### Strava Analytics
- **Workout Statistics**: Comprehensive activity tracking and performance metrics
- **Training Insights**: Detailed analysis of your fitness activities and progress
- **Activity Heatmaps**: Visual representation of your workout patterns and consistency

### Universal Features
- **Unified Dashboard**: Single interface for all your connected data sources
- **Automatic Data Collection**: Hourly background collection from all connected services
- **Privacy-First**: All data stored locally with no third-party tracking
- **Responsive Design**: Beautiful, modern UI that works on all devices

## Architecture

The application consists of three separate services:

1. **Frontend** (React): Unified analytics dashboard and user interface
2. **Backend Web Server** (Node.js): API server with OAuth for multiple services (Spotify, Strava)
3. **Data Collector** (Node.js): Background service for hourly data collection from all connected sources

## Quick Start with Docker (Recommended)

The easiest way to deploy is using Docker Compose:

```bash
# Clone the repository
git clone <your-repo-url>
cd projects

# Run the deployment script
./deploy.sh

# The script will:
# 1. Create .env file if it doesn't exist
# 2. Check your Spotify credentials
# 3. Build and start all services
# 4. Verify everything is working
```

### Manual Docker Deployment

```bash
# 1. Create .env file with your Spotify credentials
cp .env.example .env
nano .env

# 2. Start all services
docker-compose up -d

# 3. View logs
docker-compose logs -f

# 4. Access the app at http://localhost:3000
```

## Development Setup

For development, run each service separately:

### Backend Web Server
```bash
cd backend
npm install
npm run dev          # Starts on port 5000
```

### Data Collection Service
```bash
cd backend
npm run data-collector-dev    # Separate terminal
```

### Frontend
```bash
cd frontend
npm install
npm start           # Starts on port 3000
```

## Prerequisites

### For Docker Deployment
- Docker & Docker Compose
- Developer accounts for desired services (Spotify, Strava, etc.)

### For Development Setup
- Node.js 18+
- npm or yarn
- Developer accounts for desired services (Spotify, Strava, etc.)

## Configuration

### 1. Service Setup

#### Spotify (Optional)
1. Go to [Spotify Developer Dashboard](https://developer.spotify.com/dashboard)
2. Create a new app
3. Add redirect URI: `http://localhost:5000/callback`
4. Note your Client ID and Client Secret

#### Strava (Optional)
1. Go to [Strava API Settings](https://www.strava.com/settings/api)
2. Create a new app
3. Add redirect URI: `http://localhost:5000/callback/strava`
4. Note your Client ID and Client Secret

### 2. Environment Variables
Create a `.env` file in the project root with your desired service credentials:

```env
# Spotify Configuration (optional)
SPOTIFY_CLIENT_ID=your_spotify_client_id_here
SPOTIFY_CLIENT_SECRET=your_spotify_client_secret_here

# Strava Configuration (optional)
STRAVA_CLIENT_ID=your_strava_client_id_here
STRAVA_CLIENT_SECRET=your_strava_client_secret_here

# Application Configuration
REDIRECT_URI=http://localhost:5000/callback
FRONTEND_URI=http://localhost:3000
```

## Usage

1. **Start the application** (using Docker or development setup)
2. **Open** http://localhost:3000 in your browser
3. **Connect your desired services** (Spotify, Strava, etc.) from the main dashboard
4. **Use your connected services** normally (play music, record workouts, etc.)
5. **Data is collected automatically** every hour from all connected services
6. **View your analytics** across all platforms - they grow over time!

## Data Collection

- **Multi-Source**: Automatically collects data from all connected services (Spotify, Strava, etc.)
- **Hourly Collection**: Runs every hour to gather recent activity across all platforms
- **Background Process**: Separate service ensures reliable data collection without interrupting usage
- **Privacy Focused**: Only stores data from services you explicitly connect
- **Local Storage**: All data stored locally in SQLite database - never sent to third parties

## Key Features Explained

### Multi-Platform Analytics
Unified dashboard that combines data from multiple services, giving you a comprehensive view of your digital activities across platforms.

### Real Data Tracking
Unlike built-in platform stats, this tracks *actual* usage data from your activity history, providing precise insights into your habits across all connected services.

### Cross-Platform Visualizations
- **Activity Heatmaps**: GitHub-style visualizations for all connected services
- **Unified Timelines**: See all your activities across platforms in one place
- **Comparative Analytics**: Compare patterns between different types of activities

### Extensible Architecture
- **Service-Agnostic Frontend**: Displays data from any connected service
- **Modular Backend**: Easy to add new service integrations
- **Independent Data Collection**: Reliable hourly collection across all platforms
- **Unified Data Storage**: All service data stored in a consistent local format

## Docker Services

| Service | Description | Port | Purpose |
|---------|------------|------|---------|
| `frontend` | React app via Nginx | 3000→80 | Unified analytics interface |
| `backend-web` | Node.js API server | 5000 | Multi-service authentication & API |
| `data-collector` | Background service | None | Hourly collection from all sources |

## File Structure

```
projects/
├── frontend/              # React application
│   ├── src/components/   # UI components for all services
│   ├── Dockerfile        # Frontend container
│   └── nginx.conf        # Nginx configuration
├── backend/              # Node.js services
│   ├── server.js         # Multi-service web server
│   ├── data-collector.js # Multi-source collection service
│   ├── database.js       # Unified database layer
│   └── Dockerfile        # Backend container
├── docker-compose.yml    # Service orchestration
├── deploy.sh            # Deployment script
└── DEPLOYMENT.md        # Detailed deployment guide
```

## Development Commands

### Docker Commands
```bash
./deploy.sh up          # Start all services
./deploy.sh down        # Stop all services  
./deploy.sh restart     # Restart services
./deploy.sh build       # Rebuild and start
./deploy.sh logs        # View logs
./deploy.sh status      # Check service status
```

### Manual Commands
```bash
# Backend
npm run dev             # Web server development
npm run data-collector-dev  # Data collector development

# Frontend  
npm start              # Development server
npm run build          # Production build
```

## Troubleshooting

### Common Issues

1. **"No access token" errors**
   - Make sure you've connected the relevant service (Spotify, Strava, etc.)
   - Check if your service app credentials are correct in the .env file

2. **Empty analytics**
   - Ensure you're actively using your connected services
   - Wait for next hourly collection (or restart data collector)
   - Check logs: `docker-compose logs data-collector`

3. **Build failures**
   - Clean rebuild: `docker-compose build --no-cache`
   - Check disk space and Docker resources

### Viewing Logs
```bash
# All services
docker-compose logs -f

# Specific service
docker-compose logs backend-web
docker-compose logs data-collector
docker-compose logs frontend
```

## Security & Privacy

- **Local Data**: All personal data from all services stored locally in SQLite
- **Minimal Permissions**: Only requests necessary scopes from each connected service
- **Service Isolation**: Each service integration is separate and optional
- **No Tracking**: No analytics or tracking services - your data stays with you
- **Open Source**: Complete transparency of data handling across all integrations

## Roadmap

### Platform Expansion
- [ ] YouTube/YouTube Music integration
- [ ] GitHub activity tracking
- [ ] Google Fit/Apple Health integration
- [ ] Social media analytics (Twitter, Instagram)

### Feature Enhancements
- [ ] Export data to CSV/JSON for all services
- [ ] Advanced filtering and cross-platform search
- [ ] Cross-platform correlation analysis
- [ ] Custom dashboard creation
- [ ] Mobile app companion
- [ ] PostgreSQL support for larger datasets

## License

MIT License - see LICENSE file for details

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Submit a pull request

## Support

- Check the troubleshooting section above
- Review logs for error messages
- Open an issue on GitHub
- See `DEPLOYMENT.md` for detailed deployment guide 