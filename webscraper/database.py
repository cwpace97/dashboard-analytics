import sqlite3
import json
import logging
from datetime import datetime
from typing import Dict, List, Optional, Any
from config import Config
import os

logger = logging.getLogger(__name__)

class SkiResortDatabase:
    def __init__(self, db_path: str = None):
        provided_path = db_path or Config.DATABASE_PATH
        # Resolve to absolute path relative to this file if not absolute
        if not os.path.isabs(provided_path):
            base_dir = os.path.dirname(os.path.abspath(__file__))
            provided_path = os.path.abspath(os.path.join(base_dir, provided_path))
        # Ensure parent directory exists
        parent_dir = os.path.dirname(provided_path)
        if parent_dir and not os.path.exists(parent_dir):
            os.makedirs(parent_dir, exist_ok=True)
        self.db_path = provided_path
        self.init_database()
    
    def get_connection(self):
        """Get database connection"""
        return sqlite3.connect(self.db_path)
    
    def init_database(self):
        """Initialize ski resort related tables"""
        with self.get_connection() as conn:
            cursor = conn.cursor()
            
            # Ski resorts table
            cursor.execute('''
                CREATE TABLE IF NOT EXISTS ski_resorts (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    resort_key TEXT UNIQUE NOT NULL,
                    name TEXT NOT NULL,
                    url TEXT NOT NULL,
                    country TEXT,
                    timezone TEXT,
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                )
            ''')
            
            # Ski runs table
            cursor.execute('''
                CREATE TABLE IF NOT EXISTS ski_runs (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    resort_id INTEGER,
                    run_name TEXT NOT NULL,
                    difficulty TEXT,
                    sector TEXT,
                    status TEXT,
                    is_groomed BOOLEAN DEFAULT 0,
                    run_type TEXT DEFAULT 'slope',
                    scraped_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    FOREIGN KEY (resort_id) REFERENCES ski_resorts (id)
                )
            ''')
            
            # Ski lifts table
            cursor.execute('''
                CREATE TABLE IF NOT EXISTS ski_lifts (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    resort_id INTEGER,
                    lift_name TEXT NOT NULL,
                    status TEXT,
                    lift_type TEXT,
                    scraped_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    FOREIGN KEY (resort_id) REFERENCES ski_resorts (id)
                )
            ''')
            
            # Resort conditions table (for weather, snow conditions, etc.)
            cursor.execute('''
                CREATE TABLE IF NOT EXISTS resort_conditions (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    resort_id INTEGER,
                    temperature REAL,
                    weather_condition TEXT,
                    snow_depth REAL,
                    new_snow REAL,
                    conditions_data TEXT, -- JSON for additional data
                    scraped_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    FOREIGN KEY (resort_id) REFERENCES ski_resorts (id)
                )
            ''')
            
            # Scraping logs table
            cursor.execute('''
                CREATE TABLE IF NOT EXISTS scraping_logs (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    resort_id INTEGER,
                    scrape_type TEXT,
                    status TEXT,
                    runs_found INTEGER DEFAULT 0,
                    lifts_found INTEGER DEFAULT 0,
                    error_message TEXT,
                    scraped_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    FOREIGN KEY (resort_id) REFERENCES ski_resorts (id)
                )
            ''')
            
            conn.commit()
            logger.info("Ski resort database tables initialized")
    
    def add_or_update_resort(self, resort_key: str, name: str, url: str, 
                           country: str = None, timezone: str = None) -> int:
        """Add or update a ski resort"""
        with self.get_connection() as conn:
            cursor = conn.cursor()
            
            # Check if resort exists
            cursor.execute('SELECT id FROM ski_resorts WHERE resort_key = ?', (resort_key,))
            result = cursor.fetchone()
            
            if result:
                # Update existing resort
                cursor.execute('''
                    UPDATE ski_resorts 
                    SET name = ?, url = ?, country = ?, timezone = ?, updated_at = CURRENT_TIMESTAMP
                    WHERE resort_key = ?
                ''', (name, url, country, timezone, resort_key))
                resort_id = result[0]
                logger.info(f"Updated resort: {name}")
            else:
                # Insert new resort
                cursor.execute('''
                    INSERT INTO ski_resorts (resort_key, name, url, country, timezone)
                    VALUES (?, ?, ?, ?, ?)
                ''', (resort_key, name, url, country, timezone))
                resort_id = cursor.lastrowid
                logger.info(f"Added new resort: {name}")
            
            conn.commit()
            return resort_id
    
    def store_ski_runs(self, resort_id: int, runs_data: List[Dict[str, Any]]):
        """Store ski run data for a resort"""
        with self.get_connection() as conn:
            cursor = conn.cursor()
            
            # Clear existing runs for this scrape
            cursor.execute('DELETE FROM ski_runs WHERE resort_id = ?', (resort_id,))
            
            # Insert new runs data
            for run in runs_data:
                cursor.execute('''
                    INSERT INTO ski_runs (resort_id, run_name, difficulty, sector, status, is_groomed, run_type)
                    VALUES (?, ?, ?, ?, ?, ?, ?)
                ''', (
                    resort_id,
                    run.get('name'),
                    run.get('difficulty'),
                    run.get('sector'),
                    run.get('status'),
                    run.get('is_groomed', False),
                    run.get('run_type', 'slope')
                ))
            
            conn.commit()
            logger.info(f"Stored {len(runs_data)} ski runs for resort {resort_id}")
    
    def store_ski_lifts(self, resort_id: int, lifts_data: List[Dict[str, Any]]):
        """Store ski lift data for a resort"""
        with self.get_connection() as conn:
            cursor = conn.cursor()
            
            # Clear existing lifts for this scrape
            cursor.execute('DELETE FROM ski_lifts WHERE resort_id = ?', (resort_id,))
            
            # Insert new lifts data
            for lift in lifts_data:
                cursor.execute('''
                    INSERT INTO ski_lifts (resort_id, lift_name, status, lift_type)
                    VALUES (?, ?, ?, ?)
                ''', (
                    resort_id,
                    lift.get('name'),
                    lift.get('status'),
                    lift.get('lift_type')
                ))
            
            conn.commit()
            logger.info(f"Stored {len(lifts_data)} ski lifts for resort {resort_id}")
    
    def store_resort_conditions(self, resort_id: int, conditions: Dict[str, Any]):
        """Store resort weather/snow conditions"""
        with self.get_connection() as conn:
            cursor = conn.cursor()
            
            cursor.execute('''
                INSERT INTO resort_conditions 
                (resort_id, temperature, weather_condition, snow_depth, new_snow, conditions_data)
                VALUES (?, ?, ?, ?, ?, ?)
            ''', (
                resort_id,
                conditions.get('temperature'),
                conditions.get('weather_condition'),
                conditions.get('snow_depth'),
                conditions.get('new_snow'),
                json.dumps(conditions.get('additional_data', {}))
            ))
            
            conn.commit()
            logger.info(f"Stored conditions for resort {resort_id}")
    
    def log_scraping_attempt(self, resort_id: int, scrape_type: str, status: str,
                           runs_found: int = 0, lifts_found: int = 0, error_message: str = None):
        """Log a scraping attempt"""
        with self.get_connection() as conn:
            cursor = conn.cursor()
            
            cursor.execute('''
                INSERT INTO scraping_logs 
                (resort_id, scrape_type, status, runs_found, lifts_found, error_message)
                VALUES (?, ?, ?, ?, ?, ?)
            ''', (resort_id, scrape_type, status, runs_found, lifts_found, error_message))
            
            conn.commit()
    
    def get_resort_data(self, resort_key: str) -> Optional[Dict[str, Any]]:
        """Get latest data for a resort"""
        with self.get_connection() as conn:
            cursor = conn.cursor()
            
            # Get resort info
            cursor.execute('SELECT * FROM ski_resorts WHERE resort_key = ?', (resort_key,))
            resort = cursor.fetchone()
            
            if not resort:
                return None
            
            resort_id = resort[0]
            
            # Get runs
            cursor.execute('''
                SELECT run_name, difficulty, sector, status, is_groomed, run_type, scraped_at
                FROM ski_runs WHERE resort_id = ?
                ORDER BY sector, run_name
            ''', (resort_id,))
            runs = cursor.fetchall()
            
            # Get lifts
            cursor.execute('''
                SELECT lift_name, status, lift_type, scraped_at
                FROM ski_lifts WHERE resort_id = ?
                ORDER BY lift_name
            ''', (resort_id,))
            lifts = cursor.fetchall()
            
            # Get latest conditions
            cursor.execute('''
                SELECT temperature, weather_condition, snow_depth, new_snow, conditions_data, scraped_at
                FROM resort_conditions WHERE resort_id = ?
                ORDER BY scraped_at DESC LIMIT 1
            ''', (resort_id,))
            conditions = cursor.fetchone()
            
            return {
                'resort': {
                    'id': resort[0],
                    'key': resort[1],
                    'name': resort[2],
                    'url': resort[3],
                    'country': resort[4],
                    'timezone': resort[5]
                },
                'runs': [
                    {
                        'name': run[0],
                        'difficulty': run[1],
                        'sector': run[2],
                        'status': run[3],
                        'is_groomed': bool(run[4]),
                        'run_type': run[5],
                        'scraped_at': run[6]
                    }
                    for run in runs
                ],
                'lifts': [
                    {
                        'name': lift[0],
                        'status': lift[1],
                        'lift_type': lift[2],
                        'scraped_at': lift[3]
                    }
                    for lift in lifts
                ],
                'conditions': {
                    'temperature': conditions[0] if conditions else None,
                    'weather_condition': conditions[1] if conditions else None,
                    'snow_depth': conditions[2] if conditions else None,
                    'new_snow': conditions[3] if conditions else None,
                    'additional_data': json.loads(conditions[4]) if conditions and conditions[4] else {},
                    'scraped_at': conditions[5] if conditions else None
                } if conditions else None
            }
    
    def get_all_resorts_summary(self) -> List[Dict[str, Any]]:
        """Get summary data for all resorts"""
        with self.get_connection() as conn:
            cursor = conn.cursor()
            
            cursor.execute('''
                SELECT 
                    r.resort_key,
                    r.name,
                    r.country,
                    COUNT(DISTINCT sr.id) as total_runs,
                    COUNT(DISTINCT CASE WHEN sr.status = 'open' THEN sr.id END) as open_runs,
                    COUNT(DISTINCT sl.id) as total_lifts,
                    COUNT(DISTINCT CASE WHEN sl.status = 'open' THEN sl.id END) as open_lifts,
                    MAX(sr.scraped_at) as last_updated
                FROM ski_resorts r
                LEFT JOIN ski_runs sr ON r.id = sr.resort_id
                LEFT JOIN ski_lifts sl ON r.id = sl.resort_id
                GROUP BY r.id, r.resort_key, r.name, r.country
            ''')
            
            results = cursor.fetchall()
            
            return [
                {
                    'resort_key': row[0],
                    'name': row[1],
                    'country': row[2],
                    'total_runs': row[3] or 0,
                    'open_runs': row[4] or 0,
                    'total_lifts': row[5] or 0,
                    'open_lifts': row[6] or 0,
                    'last_updated': row[7]
                }
                for row in results
            ] 