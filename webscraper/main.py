#!/usr/bin/env python3
"""
Main webscraper runner for ski resort data collection
"""

import logging
import sys
import os
import time
import schedule
import argparse
from datetime import datetime
from typing import Dict, Any

# Setup path for imports
sys.path.append(os.path.dirname(os.path.abspath(__file__)))

from config import Config
from database import SkiResortDatabase
from scrapers.valle_nevado_scraper import ValleNevadoScraper
from scrapers.copper_scraper import CopperMountainScraper

# Setup logging
def setup_logging():
    """Setup logging configuration"""
    log_format = '%(asctime)s - %(name)s - %(levelname)s - %(message)s'
    logging.basicConfig(
        level=getattr(logging, Config.LOG_LEVEL.upper()),
        format=log_format,
        handlers=[
            logging.StreamHandler(sys.stdout),
            logging.FileHandler('webscraper.log', encoding='utf-8')
        ]
    )

logger = logging.getLogger(__name__)

class SkiResortScraperManager:
    """Manages all ski resort scrapers"""
    
    def __init__(self):
        self.db = SkiResortDatabase()
        self.scrapers = {
            'valle_nevado': ValleNevadoScraper(),
            'copper_mountain': CopperMountainScraper()
        }
        
        logger.info(f"Initialized scraper manager with {len(self.scrapers)} scrapers")
    
    def scrape_resort(self, resort_key: str) -> Dict[str, Any]:
        """Scrape a specific resort"""
        if resort_key not in self.scrapers:
            error_msg = f"Unknown resort: {resort_key}"
            logger.error(error_msg)
            return {'success': False, 'error': error_msg}
        
        logger.info(f"Starting scrape for {resort_key}")
        scraper = self.scrapers[resort_key]
        
        try:
            result = scraper.scrape_resort_data()
            logger.info(f"Scrape completed for {resort_key}: {result}")
            return result
        except Exception as e:
            error_msg = f"Error scraping {resort_key}: {str(e)}"
            logger.error(error_msg)
            return {'success': False, 'error': error_msg}
    
    def scrape_all_resorts(self) -> Dict[str, Any]:
        """Scrape all configured resorts"""
        start_time = time.time()
        results = {}
        
        logger.info("Starting scrape for all resorts")
        
        for resort_key in self.scrapers.keys():
            try:
                result = self.scrape_resort(resort_key)
                results[resort_key] = result
                
                # Add delay between resorts to be respectful
                if len(self.scrapers) > 1:
                    time.sleep(Config.REQUEST_DELAY)
                    
            except Exception as e:
                error_msg = f"Failed to scrape {resort_key}: {str(e)}"
                logger.error(error_msg)
                results[resort_key] = {'success': False, 'error': error_msg}
        
        duration = time.time() - start_time
        successful_scrapes = sum(1 for r in results.values() if r.get('success', False))
        
        logger.info(f"All resorts scrape completed in {duration:.2f}s")
        logger.info(f"Successful scrapes: {successful_scrapes}/{len(results)}")
        
        return {
            'results': results,
            'duration': duration,
            'successful_scrapes': successful_scrapes,
            'total_resorts': len(results)
        }
    
    def get_resort_summary(self) -> Dict[str, Any]:
        """Get summary of all resort data"""
        return self.db.get_all_resorts_summary()
    
    def get_resort_data(self, resort_key: str) -> Dict[str, Any]:
        """Get detailed data for a specific resort"""
        return self.db.get_resort_data(resort_key)

def scheduled_scrape():
    """Function to run scheduled scrapes"""
    logger.info("Running scheduled scrape")
    manager = SkiResortScraperManager()
    results = manager.scrape_all_resorts()
    
    if results['successful_scrapes'] > 0:
        logger.info(f"Scheduled scrape completed successfully: {results['successful_scrapes']} resorts updated")
    else:
        logger.warning("Scheduled scrape completed but no resorts were successfully updated")

def main():
    """Main CLI interface"""
    setup_logging()
    
    parser = argparse.ArgumentParser(description='Ski Resort Web Scraper')
    parser.add_argument('--resort', '-r', help='Scrape specific resort (e.g., valle_nevado)')
    parser.add_argument('--all', '-a', action='store_true', help='Scrape all resorts')
    parser.add_argument('--summary', '-s', action='store_true', help='Show resort summary')
    parser.add_argument('--data', '-d', help='Show detailed data for specific resort')
    parser.add_argument('--schedule', action='store_true', help='Run scheduler (continuous mode)')
    parser.add_argument('--test', '-t', action='store_true', help='Test mode - single scrape without storing')
    
    args = parser.parse_args()
    
    logger.info(f"🎿 Starting webscraper with args: {args}")
    
    try:
        manager = SkiResortScraperManager()
        logger.info(f"✅ Scraper manager initialized successfully")
    except Exception as e:
        logger.error(f"❌ Failed to initialize scraper manager: {e}")
        return 1
    
    try:
        if args.schedule:
            logger.info("Starting scheduler mode")
            logger.info(f"Scrapes will run every {Config.SCRAPE_INTERVAL_MINUTES} minutes")
            
            # Schedule regular scrapes
            schedule.every(Config.SCRAPE_INTERVAL_MINUTES).minutes.do(scheduled_scrape)
            
            # Run initial scrape
            scheduled_scrape()
            
            # Keep running
            while True:
                schedule.run_pending()
                time.sleep(60)  # Check every minute
                
        elif args.resort:
            result = manager.scrape_resort(args.resort)
            print(f"Scrape result for {args.resort}:")
            print(f"Success: {result.get('success', False)}")
            if result.get('success'):
                print(f"Runs found: {result.get('runs_found', 0)}")
                print(f"Lifts found: {result.get('lifts_found', 0)}")
                print(f"Duration: {result.get('duration', 0):.2f}s")
            else:
                print(f"Error: {result.get('error', 'Unknown error')}")
                
        elif args.all:
            results = manager.scrape_all_resorts()
            print("Scrape results for all resorts:")
            print(f"Successful scrapes: {results['successful_scrapes']}/{results['total_resorts']}")
            print(f"Total duration: {results['duration']:.2f}s")
            
            for resort, result in results['results'].items():
                status = "✅" if result.get('success') else "❌"
                print(f"{status} {resort}: {result.get('runs_found', 0)} runs, {result.get('lifts_found', 0)} lifts")
                
        elif args.summary:
            summary = manager.get_resort_summary()
            print("\nResort Summary:")
            print("-" * 80)
            for resort in summary:
                print(f"{resort['name']} ({resort['country']})")
                print(f"  Runs: {resort['open_runs']}/{resort['total_runs']} open")
                print(f"  Lifts: {resort['open_lifts']}/{resort['total_lifts']} open")
                print(f"  Last updated: {resort['last_updated'] or 'Never'}")
                print()
                
        elif args.data:
            data = manager.get_resort_data(args.data)
            if data:
                resort = data['resort']
                print(f"\nDetailed data for {resort['name']}:")
                print("-" * 50)
                print(f"Country: {resort['country']}")
                print(f"URL: {resort['url']}")
                
                if data['runs']:
                    print(f"\nSki Runs ({len(data['runs'])}):")
                    for run in data['runs'][:10]:  # Show first 10
                        status = "🟢" if run['status'] == 'open' else "🔴" if run['status'] == 'closed' else "⚪"
                        groomed = "🎿" if run['is_groomed'] else ""
                        print(f"  {status} {run['name']} ({run['difficulty']}) {groomed}")
                    
                    if len(data['runs']) > 10:
                        print(f"  ... and {len(data['runs']) - 10} more runs")
                
                if data['lifts']:
                    print(f"\nSki Lifts ({len(data['lifts'])}):")
                    for lift in data['lifts']:
                        status = "🟢" if lift['status'] == 'open' else "🔴" if lift['status'] == 'closed' else "⚪"
                        print(f"  {status} {lift['name']} ({lift['lift_type']})")
                
                if data['conditions']:
                    conditions = data['conditions']
                    print(f"\nConditions:")
                    if conditions['temperature']:
                        print(f"  Temperature: {conditions['temperature']}°C")
                    if conditions['weather_condition']:
                        print(f"  Weather: {conditions['weather_condition']}")
                    if conditions['snow_depth']:
                        print(f"  Snow depth: {conditions['snow_depth']} cm")
                    if conditions['new_snow']:
                        print(f"  New snow: {conditions['new_snow']} cm")
            else:
                print(f"No data found for resort: {args.data}")
                
        else:
            parser.print_help()
            print("\nAvailable resorts:")
            for key, scraper in manager.scrapers.items():
                print(f"  {key}: {scraper.resort_name}")
                
    except KeyboardInterrupt:
        logger.info("Shutting down gracefully...")
        sys.exit(0)
    except Exception as e:
        logger.error(f"Unexpected error: {str(e)}")
        sys.exit(1)

if __name__ == '__main__':
    main() 