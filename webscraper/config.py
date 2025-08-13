import os
from dotenv import load_dotenv

load_dotenv()

class Config:
    # Database configuration
    DATABASE_PATH = os.getenv('DATABASE_PATH', '../backend/database.db')
    
    # Selenium configuration
    HEADLESS = os.getenv('HEADLESS', 'true').lower() == 'true'
    IMPLICIT_WAIT = int(os.getenv('IMPLICIT_WAIT', '10'))
    PAGE_LOAD_TIMEOUT = int(os.getenv('PAGE_LOAD_TIMEOUT', '30'))
    
    # Request configuration
    REQUEST_TIMEOUT = int(os.getenv('REQUEST_TIMEOUT', '30'))
    REQUEST_DELAY = float(os.getenv('REQUEST_DELAY', '1.0'))
    
    # User agent for requests
    USER_AGENT = os.getenv('USER_AGENT', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36')
    
    # Logging
    LOG_LEVEL = os.getenv('LOG_LEVEL', 'INFO')
    
    # Ski resort scraping configuration
    SCRAPE_INTERVAL_MINUTES = int(os.getenv('SCRAPE_INTERVAL_MINUTES', '60'))
    
    # Supported ski resorts
    SUPPORTED_RESORTS = {
        'valle_nevado': {
            'name': 'Valle Nevado',
            'url': 'https://www.vallenevado.com/en/slopes/',
            'country': 'Chile',
            'timezone': 'America/Santiago'
        },
        'copper_mountain': {
            'name': 'Copper Mountain',
            'url': 'https://www.coppercolorado.com/the-mountain/trail-lift-info/winter-trail-report',
            'country': 'USA',
            'timezone': 'America/Denver'
        }
    } 