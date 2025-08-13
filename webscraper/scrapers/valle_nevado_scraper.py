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

class ValleNevadoScraper(BaseScraper):
    """Scraper for Valle Nevado ski resort"""
    
    def __init__(self):
        super().__init__(
            resort_key='valle_nevado',
            resort_name='Valle Nevado',
            resort_url='https://www.vallenevado.com/en/slopes/',
            country='Chile',
            timezone='America/Santiago'
        )
        
        # Difficulty mapping for Valle Nevado
        self.difficulty_mapping = {
            'beginner': 'Beginner',
            'intermediate': 'Intermediate', 
            'advanced': 'Advanced',
            'expert': 'Expert',
            'freeride': 'Expert'
        }
    
    def get_page_content(self) -> BeautifulSoup:
        """Get Valle Nevado slopes page content using Selenium"""
        # Valle Nevado appears to be a dynamic site, so we'll use Selenium
        # Wait for the slopes section to load
        return self.get_page_content_selenium(
            self.resort_url, 
            wait_for_element='.slopes, #slopes, [class*="slope"], [class*="run"]'
        )
    
    def extract_ski_runs(self, soup: BeautifulSoup) -> List[Dict[str, Any]]:
        """Extract ski run data from Valle Nevado slopes page"""
        runs = []
        
        try:
            # Look for various possible selectors for runs/slopes
            run_selectors = [
                '.slope-item',
                '.run-item', 
                '.slopes .item',
                '[class*="slope"]',
                '[class*="run"]'
            ]
            
            run_elements = []
            for selector in run_selectors:
                elements = soup.select(selector)
                if elements:
                    run_elements = elements
                    logger.info(f"Found runs using selector: {selector}")
                    break
            
            # If no specific run elements found, try to parse from text content
            if not run_elements:
                runs = self._extract_runs_from_text(soup)
            else:
                runs = self._extract_runs_from_elements(run_elements)
            
            # Try alternative parsing method based on the website structure
            if not runs:
                runs = self._extract_runs_alternative_method(soup)
            
            # Determine status from icon color next to run name (using Selenium)
            if self.driver and runs:
                try:
                    green_rgb = self._resolve_css_variable_to_rgb('--color-np-greenfluor')
                    red_rgb = self._resolve_css_variable_to_rgb('--color-np-red')
                    for run in runs:
                        name = run.get('name')
                        if not name:
                            continue
                        icon_color = self._get_neighbor_icon_color_by_text(name)
                        if icon_color:
                            status = self._status_from_icon_color(icon_color, green_rgb, red_rgb)
                            if status != 'unknown':
                                run['status'] = status
                except Exception as e:
                    logger.warning(f"Failed to determine run statuses from icon colors: {e}")
            
            logger.info(f"Extracted {len(runs)} ski runs from Valle Nevado")
            return runs
            
        except Exception as e:
            logger.error(f"Error extracting ski runs: {str(e)}")
            return []
    
    def _extract_runs_from_elements(self, run_elements: List) -> List[Dict[str, Any]]:
        """Extract runs from HTML elements"""
        runs = []
        
        for element in run_elements:
            try:
                run_data = {}
                
                # Try to extract run name
                name_selectors = ['.name', '.title', 'h3', 'h4', '.run-name', '.slope-name']
                for selector in name_selectors:
                    name_elem = element.select_one(selector)
                    if name_elem:
                        run_data['name'] = name_elem.get_text(strip=True)
                        break
                
                # Try to extract difficulty
                difficulty_selectors = ['.difficulty', '.level', '.type', '[class*="difficulty"]']
                for selector in difficulty_selectors:
                    diff_elem = element.select_one(selector)
                    if diff_elem:
                        run_data['difficulty'] = self._normalize_difficulty(diff_elem.get_text(strip=True))
                        break
                
                # Try to extract status
                status_selectors = ['.status', '.open', '.closed', '[class*="status"]']
                for selector in status_selectors:
                    status_elem = element.select_one(selector)
                    if status_elem:
                        run_data['status'] = self._normalize_status(status_elem.get_text(strip=True))
                        break
                
                # Try to extract sector/area
                sector_selectors = ['.sector', '.area', '.zone', '[class*="sector"]']
                for selector in sector_selectors:
                    sector_elem = element.select_one(selector)
                    if sector_elem:
                        run_data['sector'] = sector_elem.get_text(strip=True)
                        break
                
                # Check for groomed status
                groomed_indicators = ['groomed', 'prepared', 'maintained']
                element_text = element.get_text().lower()
                run_data['is_groomed'] = any(indicator in element_text for indicator in groomed_indicators)
                
                if run_data.get('name'):
                    runs.append(run_data)
                    
            except Exception as e:
                logger.warning(f"Error parsing run element: {str(e)}")
                continue
                
        return runs
    
    def _extract_runs_from_text(self, soup: BeautifulSoup) -> List[Dict[str, Any]]:
        """Extract runs from text content when structured elements aren't found"""
        runs = []
        
        try:
            # Based on the website content, look for run names and their status
            text_content = soup.get_text()
            
            # Common run names from Valle Nevado (based on the search results)
            known_runs = [
                'Diablada', 'Retorno Medio', 'Cancán', 'Fox Trot', 'Retorno Bajo', 'Camino Bajo',
                'Vals', 'Charlestón', 'Twist', 'Shake', 'La Ola', 'El Plomo', 'Cerro Amarillo',
                'Camino del Inca', 'Camino Tres Puntas', 'Cascada', 'Adrenalina', 'Pirca', 'Ostra',
                'A Todo Pulmón', 'La Felicidad', 'La Oficina', 'El Dedo', 'Eclipse', 'Momia',
                'Rock & Roll', 'Luna', 'Sol II', 'Sol I', 'Samba', 'Retorno Alto', 'Lazo',
                'Tango I', 'Tango II', 'Milonga', 'El Beso', 'Camino Alto', 'Camino El Trote',
                'Carrusel', 'Cuando I', 'Cuando II', 'Tap I', 'Tap II', 'Polka', 'Snowpark',
                'Boarder Cross', 'La Parva', 'Colorado'
            ]
            
            # Sectors from Valle Nevado
            sectors = {
                'Sector Mirador': ['Diablada', 'Retorno Medio', 'Cancán', 'Fox Trot', 'Retorno Bajo', 'Camino Bajo'],
                'Freestyle': ['Snowpark', 'Boarder Cross'],
                'Ski In/Out': ['Ski In/Out Mirador del Inca', 'Ski In/Out Valle del Sol', 'Ski In/Out Valle Blanco/Cerro Pintor'],
                'Connections': ['La Parva', 'Colorado'],
                'Tres Puntas': ['Vals', 'Charlestón', 'Twist', 'Shake', 'La Ola', 'El Plomo', 'Cerro Amarillo', 'Camino del Inca', 'Camino Tres Puntas'],
                'Sector Inca': ['Cascada', 'Adrenalina', 'Pirca', 'Ostra'],
                'Sector Ancla': ['A Todo Pulmón', 'La Felicidad', 'La Oficina'],
                'Andes': ['El Dedo', 'Eclipse', 'Momia', 'Rock & Roll', 'Luna', 'Sol II', 'Sol I', 'Samba', 'Retorno Alto', 'Lazo'],
                'Ballicas': ['Tango I', 'Tango II', 'Milonga', 'El Beso', 'Camino Alto', 'Camino El Trote'],
                'Prado/Góndola': ['Carrusel', 'Cuando I', 'Cuando II', 'Tap I', 'Tap II', 'Polka']
            }
            
            # Look for groomed/not groomed indicators
            groomed_pattern = r'(Groomed|Not groomed)'
            
            for sector, sector_runs in sectors.items():
                for run_name in sector_runs:
                    if run_name.lower() in text_content.lower():
                        run_data = {
                            'name': run_name,
                            'sector': sector,
                            'difficulty': self._guess_difficulty_from_name(run_name),
                            'status': 'unknown',  # Default status
                            'is_groomed': False,  # Default
                            'run_type': 'slope'
                        }
                        
                        # Check if it's marked as groomed in the text
                        run_context = self._extract_run_context(text_content, run_name)
                        if 'groomed' in run_context.lower() and 'not groomed' not in run_context.lower():
                            run_data['is_groomed'] = True
                        
                        # Special handling for freestyle areas
                        if sector == 'Freestyle':
                            run_data['run_type'] = 'terrain_park' if 'park' in run_name.lower() else 'boardercross'
                        elif 'freeride' in run_name.lower() or sector == 'Freeride':
                            run_data['run_type'] = 'freeride'
                            run_data['difficulty'] = 'Expert'
                        
                        runs.append(run_data)
            
            return runs
            
        except Exception as e:
            logger.error(f"Error extracting runs from text: {str(e)}")
            return []
    
    def _extract_runs_alternative_method(self, soup: BeautifulSoup) -> List[Dict[str, Any]]:
        """Alternative method to extract runs by looking for specific patterns"""
        runs = []
        
        try:
            # Look for any elements that might contain run information
            potential_run_containers = soup.find_all(['div', 'li', 'tr', 'section'], 
                                                   class_=re.compile(r'(run|slope|piste|trail)', re.I))
            
            for container in potential_run_containers:
                text = container.get_text(strip=True)
                
                # Skip empty or very short text
                if len(text) < 3:
                    continue
                
                # Look for patterns that might indicate a run
                # e.g., "Diablada - Groomed" or "Fox Trot (Intermediate)"
                if any(keyword in text.lower() for keyword in ['groomed', 'not groomed', 'open', 'closed']):
                    run_data = self._parse_run_from_text(text)
                    if run_data:
                        runs.append(run_data)
            
            return runs
            
        except Exception as e:
            logger.error(f"Error in alternative extraction method: {str(e)}")
            return []
    
    def _parse_run_from_text(self, text: str) -> Optional[Dict[str, Any]]:
        """Parse run data from a text string"""
        try:
            # Clean up the text
            text = text.strip()
            
            # Skip if text is too generic
            generic_terms = ['slopes', 'lifts', 'conditions', 'weather', 'status']
            if any(term in text.lower() for term in generic_terms) and len(text.split()) < 3:
                return None
            
            run_data = {
                'name': text,
                'difficulty': 'Unknown',
                'status': 'unknown',
                'is_groomed': False,
                'run_type': 'slope'
            }
            
            # Extract groomed status
            if 'groomed' in text.lower() and 'not groomed' not in text.lower():
                run_data['is_groomed'] = True
                # Remove groomed indicator from name
                run_data['name'] = re.sub(r'\s*-?\s*(groomed|prepared)\s*', '', text, flags=re.I).strip()
            elif 'not groomed' in text.lower():
                run_data['is_groomed'] = False
                run_data['name'] = re.sub(r'\s*-?\s*not groomed\s*', '', text, flags=re.I).strip()
            
            # Try to extract difficulty if present
            difficulty_patterns = [
                r'\((beginner|intermediate|advanced|expert)\)',
                r'-(beginner|intermediate|advanced|expert)',
                r'(beginner|intermediate|advanced|expert)\s*:'
            ]
            
            for pattern in difficulty_patterns:
                match = re.search(pattern, text, re.I)
                if match:
                    run_data['difficulty'] = self._normalize_difficulty(match.group(1))
                    run_data['name'] = re.sub(pattern, '', text, flags=re.I).strip()
                    break
            
            # Clean up the name
            run_data['name'] = re.sub(r'\s+', ' ', run_data['name']).strip()
            
            return run_data if run_data['name'] else None
            
        except Exception as e:
            logger.warning(f"Error parsing run text '{text}': {str(e)}")
            return None
    
    def _extract_run_context(self, text: str, run_name: str) -> str:
        """Extract context around a run name from text"""
        try:
            # Find the run name in the text and get surrounding context
            index = text.lower().find(run_name.lower())
            if index == -1:
                return ""
            
            # Get 100 characters before and after
            start = max(0, index - 100)
            end = min(len(text), index + len(run_name) + 100)
            
            return text[start:end]
            
        except Exception:
            return ""
    
    def _guess_difficulty_from_name(self, run_name: str) -> str:
        """Guess difficulty based on run name patterns"""
        name_lower = run_name.lower()
        
        # Expert/Advanced indicators
        if any(term in name_lower for term in ['plomo', 'dedo', 'rock', 'adrenalina', 'freeride', 'expert']):
            return 'Expert'
        elif any(term in name_lower for term in ['advanced', 'negro', 'black']):
            return 'Advanced'
        elif any(term in name_lower for term in ['intermediate', 'rojo', 'red', 'azul', 'blue']):
            return 'Intermediate'
        elif any(term in name_lower for term in ['beginner', 'verde', 'green', 'camino']):
            return 'Beginner'
        else:
            return 'Intermediate'  # Default to intermediate
    
    def _normalize_difficulty(self, difficulty: str) -> str:
        """Normalize difficulty level"""
        difficulty_lower = difficulty.lower().strip()
        
        if difficulty_lower in ['beginner', 'green', 'verde', 'principiante']:
            return 'Beginner'
        elif difficulty_lower in ['intermediate', 'blue', 'azul', 'intermedio']:
            return 'Intermediate'
        elif difficulty_lower in ['advanced', 'red', 'rojo', 'avanzado']:
            return 'Advanced'
        elif difficulty_lower in ['expert', 'black', 'negro', 'experto', 'freeride']:
            return 'Expert'
        else:
            return 'Unknown'
    
    def _normalize_status(self, status: str) -> str:
        """Normalize run status"""
        status_lower = status.lower().strip()
        
        if status_lower in ['open', 'abierto', 'available', 'operational']:
            return 'open'
        elif status_lower in ['closed', 'cerrado', 'unavailable', 'not operational']:
            return 'closed'
        else:
            return 'unknown'
    
    def extract_ski_lifts(self, soup: BeautifulSoup) -> List[Dict[str, Any]]:
        """Extract ski lift data from Valle Nevado page"""
        lifts = []
        
        try:
            # Known lifts from Valle Nevado
            known_lifts = [
                'Andes Express', 'Ballicas', 'Candonga', 'Carrusel', 'Embalse',
                'Escondida', 'Góndola', 'Mirador', 'Prado', 'Tres Puntas',
                'Vaivén', 'Valle del Inca', 'Ancla'
            ]
            
            # Resolve color variables once
            green_rgb = None
            red_rgb = None
            if self.driver:
                try:
                    green_rgb = self._resolve_css_variable_to_rgb('--color-np-greenfluor')
                    red_rgb = self._resolve_css_variable_to_rgb('--color-np-red')
                except Exception as e:
                    logger.warning(f"Could not resolve CSS variables for status colors: {e}")
            
            for lift_name in known_lifts:
                lift_data = {
                    'name': lift_name,
                    'status': 'unknown',  # Default status
                    'lift_type': self._guess_lift_type(lift_name)
                }
                
                # Determine status by inspecting the SVG icon color next to the lift name
                if self.driver and green_rgb and red_rgb:
                    try:
                        icon_color = self._get_neighbor_icon_color_by_text(lift_name)
                        if icon_color:
                            lift_data['status'] = self._status_from_icon_color(icon_color, green_rgb, red_rgb)
                    except Exception as e:
                        logger.debug(f"Status icon not found for lift '{lift_name}': {e}")
                
                lifts.append(lift_data)
            
            logger.info(f"Extracted {len(lifts)} ski lifts from Valle Nevado")
            return lifts
            
        except Exception as e:
            logger.error(f"Error extracting ski lifts: {str(e)}")
            return []
    
    def _guess_lift_type(self, lift_name: str) -> str:
        """Guess lift type based on name"""
        name_lower = lift_name.lower()
        
        if 'gondola' in name_lower or 'góndola' in name_lower:
            return 'gondola'
        elif 'express' in name_lower:
            return 'chairlift'
        elif any(term in name_lower for term in ['magic', 'carpet', 'surface']):
            return 'surface_lift'
        else:
            return 'chairlift'  # Default assumption
    
    def extract_conditions(self, soup: BeautifulSoup) -> Optional[Dict[str, Any]]:
        """Extract weather and conditions data from Valle Nevado page"""
        try:
            conditions = {}
            
            # Look for temperature information
            temp_selectors = [
                '.temperature',
                '.temp',
                '[class*="temperature"]',
                '[class*="weather"]'
            ]
            
            for selector in temp_selectors:
                temp_elem = soup.select_one(selector)
                if temp_elem:
                    temp_text = temp_elem.get_text(strip=True)
                    # Extract temperature value
                    temp_match = re.search(r'(-?\d+(?:\.\d+)?)\s*°?[CF]?', temp_text)
                    if temp_match:
                        conditions['temperature'] = float(temp_match.group(1))
                        break
            
            # Look for weather condition
            weather_keywords = ['sunny', 'cloudy', 'snow', 'rain', 'clear', 'overcast']
            text_content = soup.get_text().lower()
            
            for keyword in weather_keywords:
                if keyword in text_content:
                    conditions['weather_condition'] = keyword.title()
                    break
            
            # Additional data that might be useful
            additional_data = {}
            
            # Look for snow depth, new snow, etc.
            snow_patterns = [
                r'snow depth[:\s]+(\d+(?:\.\d+)?)\s*(cm|inches?|\")',
                r'base[:\s]+(\d+(?:\.\d+)?)\s*(cm|inches?|\")',
                r'new snow[:\s]+(\d+(?:\.\d+)?)\s*(cm|inches?|\")'
            ]
            
            for pattern in snow_patterns:
                match = re.search(pattern, text_content, re.I)
                if match:
                    value = float(match.group(1))
                    unit = match.group(2).lower()
                    
                    # Convert to cm if needed
                    if unit in ['inches', 'inch', '"']:
                        value = value * 2.54
                    
                    if 'new snow' in pattern:
                        conditions['new_snow'] = value
                    else:
                        conditions['snow_depth'] = value
            
            conditions['additional_data'] = additional_data
            
            return conditions if conditions else None
            
        except Exception as e:
            logger.error(f"Error extracting conditions: {str(e)}")
            return None 