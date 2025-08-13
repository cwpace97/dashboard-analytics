import logging
import re
from typing import Dict, List, Optional, Any
from bs4 import BeautifulSoup
import sys
import os

# Add parent directory to path to import base_scraper
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from base_scraper import BaseScraper

logger = logging.getLogger(__name__)

class CopperMountainScraper(BaseScraper):
    """Scraper for Copper Mountain ski resort"""
    
    def __init__(self):
        super().__init__(
            resort_key='copper_mountain',
            resort_name='Copper Mountain',
            resort_url='https://www.coppercolorado.com/the-mountain/trail-lift-info/winter-trail-report',
            country='USA',
            timezone='America/Denver'
        )
    
    def get_page_content(self) -> BeautifulSoup:
        """Load Copper Mountain page, expand panels, and return parsed content."""
        # Use Selenium, the page is dynamic and has expandable panels
        soup = self.get_page_content_selenium(self.resort_url, wait_for_element='table, tr, .panel-icon')
        try:
            if self.driver:
                from selenium.webdriver.common.by import By
                # Expand all panels if collapsible icons exist
                panel_buttons = self.driver.find_elements(By.CSS_SELECTOR, 'span.panel-icon')
                for btn in panel_buttons:
                    try:
                        btn.click()
                    except Exception:
                        continue
                # Small pause to allow DOM update
                import time as _time
                _time.sleep(1)
                # Refresh soup after interactions
                page_source = self.driver.page_source
                soup = BeautifulSoup(page_source, 'html.parser')
        except Exception as e:
            logger.debug(f"Panel expansion skipped/failed: {e}")
        return soup
    
    def extract_ski_runs(self, soup: BeautifulSoup) -> List[Dict[str, Any]]:
        """Extract ski run data using Selenium DOM traversal, fallback to BeautifulSoup if needed."""
        runs: List[Dict[str, Any]] = []
        try:
            if self.driver:
                from selenium.webdriver.common.by import By
                rows = self.driver.find_elements(By.TAG_NAME, 'tr')
                for row in rows:
                    try:
                        # If row has a 'type' cell, it's a lift row in Copper's layout; skip here
                        has_type_cell = False
                        try:
                            row.find_element(By.XPATH, ".//*[name()='td'][@class='type']")
                            has_type_cell = True
                        except Exception:
                            has_type_cell = False
                        if has_type_cell:
                            continue
                        # Parse run name
                        try:
                            name_el = row.find_element(By.CLASS_NAME, 'name')
                            run_name = name_el.get_attribute('innerText').strip()
                        except Exception:
                            continue
                        if not run_name:
                            continue
                        # Parse difficulty via class on inner div under .difficulty
                        difficulty = 'Unknown'
                        try:
                            diff_div = row.find_element(By.CLASS_NAME, 'difficulty').find_element(By.TAG_NAME, 'div')
                            diff_cls = diff_div.get_attribute('class') or ''
                            difficulty = self._map_copper_difficulty(diff_cls)
                        except Exception:
                            pass
                        # Determine status by presence of green path fill
                        status = 'unknown'
                        try:
                            # Copper used an SVG path fill of #8BC53F for open in old site
                            row.find_element(By.XPATH, ".//*[name()='path'][@fill='#8BC53F']")
                            status = 'open'
                        except Exception:
                            # Try color-based detection near the name as fallback
                            try:
                                green_rgb = self._resolve_css_variable_to_rgb('--green')  # best-effort generic
                                red_rgb = self._resolve_css_variable_to_rgb('--red')
                                icon_color = self._get_neighbor_icon_color_by_text(run_name)
                                if icon_color:
                                    status = self._status_from_icon_color(icon_color, green_rgb, red_rgb)
                            except Exception:
                                status = 'unknown'
                        run_obj = {
                            'name': run_name,
                            'difficulty': difficulty,
                            'sector': None,
                            'status': status,
                            'is_groomed': False,
                            'run_type': 'slope'
                        }
                        runs.append(run_obj)
                    except Exception as e:
                        logger.debug(f"Error parsing run row: {e}")
                        continue
            
            # Fallback: soup-based extraction if Selenium path failed
            if not runs and soup:
                for tr in soup.find_all('tr'):
                    # Skip if looks like a lift row (has td.type)
                    if tr.find('td', { 'class': 'type' }):
                        continue
                    name_td = tr.find(class_='name')
                    if not name_td:
                        continue
                    run_name = name_td.get_text(strip=True)
                    if not run_name:
                        continue
                    difficulty = 'Unknown'
                    diff_cell = tr.find(class_='difficulty')
                    if diff_cell and diff_cell.find('div'):
                        diff_cls = ' '.join(diff_cell.find('div').get('class', []))
                        difficulty = self._map_copper_difficulty(diff_cls)
                    runs.append({
                        'name': run_name,
                        'difficulty': difficulty,
                        'sector': None,
                        'status': 'unknown',
                        'is_groomed': False,
                        'run_type': 'slope'
                    })
            
            logger.info(f"Extracted {len(runs)} ski runs from Copper Mountain")
            return runs
        except Exception as e:
            logger.error(f"Error extracting ski runs for Copper Mountain: {str(e)}")
            return []
    
    def extract_ski_lifts(self, soup: BeautifulSoup) -> List[Dict[str, Any]]:
        """Extract ski lift data using Selenium DOM traversal, fallback to BeautifulSoup."""
        lifts: List[Dict[str, Any]] = []
        try:
            if self.driver:
                from selenium.webdriver.common.by import By
                rows = self.driver.find_elements(By.TAG_NAME, 'tr')
                for row in rows:
                    try:
                        # Identify lift rows by presence of td.type
                        try:
                            row.find_element(By.XPATH, ".//*[name()='td'][@class='type']")
                        except Exception:
                            continue
                        # Lift name
                        try:
                            name_el = row.find_element(By.CLASS_NAME, 'name')
                            lift_name = name_el.get_attribute('innerText').strip()
                        except Exception:
                            continue
                        if not lift_name:
                            continue
                        # Lift type from .type cell text
                        lift_type = 'chairlift'
                        try:
                            lift_type_text = row.find_element(By.CLASS_NAME, 'type').get_attribute('innerText').strip()
                            lift_type = self._map_copper_lift_type(lift_type_text)
                        except Exception:
                            pass
                        # Status via SVG fill or nearby icon color
                        status = 'unknown'
                        try:
                            row.find_element(By.XPATH, ".//*[name()='path'][@fill='#8BC53F']")
                            status = 'open'
                        except Exception:
                            try:
                                green_rgb = self._resolve_css_variable_to_rgb('--green')
                                red_rgb = self._resolve_css_variable_to_rgb('--red')
                                icon_color = self._get_neighbor_icon_color_by_text(lift_name)
                                if icon_color:
                                    status = self._status_from_icon_color(icon_color, green_rgb, red_rgb)
                            except Exception:
                                status = 'unknown'
                        lifts.append({
                            'name': lift_name,
                            'status': status,
                            'lift_type': lift_type
                        })
                    except Exception as e:
                        logger.debug(f"Error parsing lift row: {e}")
                        continue
            
            # Fallback: soup-based extraction
            if not lifts and soup:
                for tr in soup.find_all('tr'):
                    type_td = tr.find('td', { 'class': 'type' })
                    if not type_td:
                        continue
                    name_td = tr.find(class_='name')
                    if not name_td:
                        continue
                    lift_name = name_td.get_text(strip=True)
                    lift_type = self._map_copper_lift_type(type_td.get_text(strip=True))
                    lifts.append({
                        'name': lift_name,
                        'status': 'unknown',
                        'lift_type': lift_type
                    })
            
            logger.info(f"Extracted {len(lifts)} ski lifts from Copper Mountain")
            return lifts
        except Exception as e:
            logger.error(f"Error extracting ski lifts for Copper Mountain: {str(e)}")
            return []
    
    def extract_conditions(self, soup: BeautifulSoup) -> Optional[Dict[str, Any]]:
        """Best-effort extraction for conditions. Copper page may not include weather on the same page."""
        try:
            conditions: Dict[str, Any] = {}
            # Attempt to find a Snow Report/Conditions widget text
            text = soup.get_text(" ").lower() if soup else ''
            # Rudimentary extraction of temperature like "-4°" or "23°F"
            temp_match = re.search(r'(-?\d+(?:\.\d+)?)\s*°\s*[cf]?', text)
            if temp_match:
                try:
                    conditions['temperature'] = float(temp_match.group(1))
                except Exception:
                    pass
            # Weather keywords
            for kw in ['sunny', 'cloudy', 'snow', 'rain', 'clear', 'overcast']:
                if kw in text:
                    conditions['weather_condition'] = kw.title()
                    break
            return conditions if conditions else None
        except Exception as e:
            logger.debug(f"Conditions extraction failed for Copper Mountain: {e}")
            return None
    
    def _map_copper_difficulty(self, class_text: str) -> str:
        """Map Copper's difficulty class names to normalized difficulty levels."""
        cls = class_text.lower()
        if 'difficulty-level-green' in cls:
            return 'Beginner'
        if 'difficulty-level-blue' in cls:
            return 'Intermediate'
        if 'difficulty-level-black-3' in cls or 'difficulty-level-black-2' in cls or 'difficulty-level-black' in cls:
            return 'Expert'
        return 'Unknown'
    
    def _map_copper_lift_type(self, type_text: str) -> str:
        """Map Copper's lift type text to normalized types."""
        t = (type_text or '').strip().lower()
        if 'gondola' in t:
            return 'gondola'
        if 'surface' in t or 'carpet' in t or 'rope' in t:
            return 'surface_lift'
        if 'tram' in t or 'aerial' in t:
            return 'tram'
        # Default assumption
        return 'chairlift'