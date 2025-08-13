# Ski Resort Web Scraper

A comprehensive web scraping system for collecting ski resort data including run status, lift operations, weather conditions, and more. Built with Python, Selenium, and BeautifulSoup for reliable data extraction from dynamic websites.

## Features

- **Multi-Resort Support**: Easily extensible to support multiple ski resorts
- **Dynamic Content Handling**: Uses Selenium for JavaScript-heavy websites
- **Robust Data Extraction**: Multiple fallback strategies for data parsing
- **Database Integration**: Stores data in SQLite for easy access
- **Scheduled Collection**: Automatic data updates on configurable intervals
- **Docker Support**: Containerized deployment with Chrome headless support
- **API Integration**: RESTful endpoints for accessing scraped data
- **Logging & Monitoring**: Comprehensive logging and error tracking

## Supported Resorts

- **Valle Nevado** (Chile) - Full implementation with runs, lifts, and conditions

## Architecture

```
webscraper/
├── config.py              # Configuration settings
├── database.py             # Database operations
├── base_scraper.py         # Base scraper class
├── scrapers/
│   └── valle_nevado_scraper.py  # Valle Nevado specific implementation
├── main.py                 # CLI runner and scheduler
├── requirements.txt        # Python dependencies
├── Dockerfile             # Container configuration
└── README.md              # This file
```

## Installation

### Local Development

1. **Clone the repository**
   ```bash
   git clone <repository-url>
   cd webscraper
   ```

2. **Install Python dependencies**
   ```bash
   pip install -r requirements.txt
   ```

3. **Install Chrome/Chromium** (required for Selenium)
   ```bash
   # Ubuntu/Debian
   sudo apt-get install google-chrome-stable
   
   # macOS with Homebrew
   brew install --cask google-chrome
   ```

4. **Configure environment**
   ```bash
   cp env.example .env
   # Edit .env with your settings
   ```

### Docker Deployment

The webscraper is included in the main docker-compose.yml:

```bash
docker-compose up webscraper
```

## Usage

### Command Line Interface

```bash
# Show available commands
python main.py --help

# Scrape all resorts
python main.py --all

# Scrape specific resort
python main.py --resort valle_nevado

# Show resort summary
python main.py --summary

# Show detailed data for a resort
python main.py --data valle_nevado

# Run scheduler (continuous mode)
python main.py --schedule
```

### API Endpoints

The backend server provides these endpoints:

- `GET /api/ski-resorts` - Get all resorts summary
- `GET /api/ski-resorts/:resortKey` - Get detailed resort data
- `POST /api/ski-resorts/scrape` - Trigger scrape for all resorts
- `POST /api/ski-resorts/:resortKey/scrape` - Trigger scrape for specific resort

### Frontend Integration

The React component `SkiResortDashboard` provides a user interface for:

- Viewing resort summaries
- Accessing detailed run and lift information
- Triggering manual data updates
- Real-time status indicators

## Data Structure

### Ski Runs
```json
{
  "name": "Diablada",
  "difficulty": "Intermediate",
  "sector": "Sector Mirador",
  "status": "open",
  "is_groomed": true,
  "run_type": "slope"
}
```

### Ski Lifts
```json
{
  "name": "Andes Express",
  "status": "open",
  "lift_type": "chairlift"
}
```

### Conditions
```json
{
  "temperature": 6.0,
  "weather_condition": "Clear",
  "snow_depth": 120.0,
  "new_snow": 5.0,
  "additional_data": {}
}
```

## Configuration

### Environment Variables

- `DATABASE_PATH`: Path to SQLite database file
- `HEADLESS`: Run Chrome in headless mode (true/false)
- `IMPLICIT_WAIT`: Selenium implicit wait time (seconds)
- `PAGE_LOAD_TIMEOUT`: Page load timeout (seconds)
- `REQUEST_TIMEOUT`: HTTP request timeout (seconds)
- `REQUEST_DELAY`: Delay between requests (seconds)
- `LOG_LEVEL`: Logging level (DEBUG, INFO, WARNING, ERROR)
- `SCRAPE_INTERVAL_MINUTES`: Scheduled scrape interval

### Adding New Resorts

1. **Create a new scraper class**
   ```python
   # webscraper/scrapers/new_resort_scraper.py
   from base_scraper import BaseScraper
   
   class NewResortScraper(BaseScraper):
       def __init__(self):
           super().__init__(
               resort_key='new_resort',
               resort_name='New Resort',
               resort_url='https://example.com',
               country='Country',
               timezone='Timezone'
           )
       
       def get_page_content(self):
           # Implementation
           pass
       
       def extract_ski_runs(self, soup):
           # Implementation
           pass
       
       def extract_ski_lifts(self, soup):
           # Implementation
           pass
       
       def extract_conditions(self, soup):
           # Implementation
           pass
   ```

2. **Register the scraper**
   ```python
   # In main.py
   from scrapers.new_resort_scraper import NewResortScraper
   
   self.scrapers = {
       'valle_nevado': ValleNevadoScraper(),
       'new_resort': NewResortScraper()
   }
   ```

3. **Update configuration**
   ```python
   # In config.py
   SUPPORTED_RESORTS = {
       'valle_nevado': {...},
       'new_resort': {
           'name': 'New Resort',
           'url': 'https://example.com',
           'country': 'Country',
           'timezone': 'Timezone'
       }
   }
   ```

## Database Schema

The scraper uses SQLite with the following tables:

- **ski_resorts**: Resort information
- **ski_runs**: Individual run data
- **ski_lifts**: Lift information
- **resort_conditions**: Weather and snow conditions
- **scraping_logs**: Scraping attempt logs

## Error Handling

The scraper includes comprehensive error handling:

- **Network Issues**: Automatic retries with exponential backoff
- **Parsing Errors**: Multiple fallback strategies
- **Rate Limiting**: Respectful delays between requests
- **Logging**: Detailed error logs with context
- **Graceful Degradation**: Partial data collection on errors

## Performance Considerations

- **Caching**: Implements intelligent caching to avoid unnecessary requests
- **Rate Limiting**: Respects website rate limits
- **Resource Management**: Proper cleanup of browser instances
- **Memory Usage**: Optimized for long-running processes
- **Concurrent Processing**: Efficient handling of multiple resorts

## Monitoring

### Logs

Logs are written to both console and file (`webscraper.log`):

```
2024-01-15 10:30:00 - valle_nevado_scraper - INFO - Starting scrape for Valle Nevado
2024-01-15 10:30:05 - valle_nevado_scraper - INFO - Found 45 ski runs, 13 lifts
2024-01-15 10:30:05 - valle_nevado_scraper - INFO - Scrape completed in 5.2s
```

### Health Checks

The scraper provides health check endpoints and status reporting:

```bash
# Check scraper status
python main.py --summary
```

## Troubleshooting

### Common Issues

1. **Chrome Driver Issues**
   ```bash
   # Update Chrome driver
   pip install --upgrade webdriver-manager
   ```

2. **Permission Errors**
   ```bash
   # Fix file permissions
   chmod +x main.py
   ```

3. **Network Timeouts**
   ```bash
   # Increase timeout in .env
   PAGE_LOAD_TIMEOUT=60
   REQUEST_TIMEOUT=60
   ```

### Debug Mode

Enable debug logging for troubleshooting:

```bash
export LOG_LEVEL=DEBUG
python main.py --resort valle_nevado
```

## Contributing

1. Fork the repository
2. Create a feature branch
3. Add your scraper implementation
4. Include tests and documentation
5. Submit a pull request

## License

This project is licensed under the MIT License - see the LICENSE file for details.

## Disclaimer

This scraper is designed to be respectful of website resources and follows best practices for web scraping. Always check website terms of service and robots.txt before scraping, and implement appropriate rate limiting and caching. 