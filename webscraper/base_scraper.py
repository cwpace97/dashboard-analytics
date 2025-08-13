import logging
import time
import requests
from abc import ABC, abstractmethod
from typing import Dict, List, Optional, Any
from bs4 import BeautifulSoup
from config import Config
from database import SkiResortDatabase

logger = logging.getLogger(__name__)

class BaseScraper(ABC):
    """Base class for ski resort scrapers"""
    
    def __init__(self, resort_key: str, resort_name: str, resort_url: str, 
                 country: str = None, timezone: str = None):
        self.resort_key = resort_key
        self.resort_name = resort_name
        self.resort_url = resort_url
        self.country = country
        self.timezone = timezone
        
        self.db = SkiResortDatabase()
        self.driver = None
        self.session = requests.Session()
        
        # Setup session headers
        self.session.headers.update({
            'User-Agent': Config.USER_AGENT,
            'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
            'Accept-Language': 'en-US,en;q=0.5',
            'Accept-Encoding': 'gzip, deflate',
            'Connection': 'keep-alive',
            'Upgrade-Insecure-Requests': '1',
        })
        
        # Ensure resort exists in database
        self.resort_id = self.db.add_or_update_resort(
            self.resort_key, self.resort_name, self.resort_url, 
            self.country, self.timezone
        )
    
    def setup_selenium_driver(self) -> Any:
        """Setup Chrome/Chromium driver with appropriate options. Selenium is imported lazily here."""
        # Lazy imports to avoid requiring Selenium unless needed
        from selenium import webdriver
        from selenium.webdriver.chrome.options import Options
        from selenium.webdriver.chrome.service import Service
        from webdriver_manager.chrome import ChromeDriverManager
        
        chrome_options = Options()
        
        if Config.HEADLESS:
            chrome_options.add_argument('--headless')
        
        # Additional Chrome options for better compatibility
        chrome_options.add_argument('--no-sandbox')
        chrome_options.add_argument('--disable-dev-shm-usage')
        chrome_options.add_argument('--disable-gpu')
        chrome_options.add_argument('--window-size=1920,1080')
        chrome_options.add_argument(f'--user-agent={Config.USER_AGENT}')
        chrome_options.add_argument('--disable-blink-features=AutomationControlled')
        chrome_options.add_experimental_option("excludeSwitches", ["enable-automation"])
        chrome_options.add_experimental_option('useAutomationExtension', False)
        
        # Additional options for Docker/container environments
        chrome_options.add_argument('--disable-extensions')
        chrome_options.add_argument('--disable-plugins')
        chrome_options.add_argument('--disable-images')
        chrome_options.add_argument('--remote-debugging-port=9222')
        chrome_options.add_argument('--disable-web-security')
        chrome_options.add_argument('--allow-running-insecure-content')
        
        driver = None
        
        try:
            # Try to use system Chrome/Chromium first (for containers)
            import shutil
            
            # Check for chromium-browser (common in containers)
            if shutil.which('chromium') or shutil.which('chromium-browser'):
                chrome_options.binary_location = shutil.which('chromium') or shutil.which('chromium-browser')
                logger.info("Using system Chromium browser")
                
                # Try to use system chromedriver
                if shutil.which('chromedriver'):
                    service = Service(shutil.which('chromedriver'))
                    driver = webdriver.Chrome(service=service, options=chrome_options)
                else:
                    # Fallback to webdriver-manager
                    service = Service(ChromeDriverManager().install())
                    driver = webdriver.Chrome(service=service, options=chrome_options)
            
            # Check for google-chrome
            elif shutil.which('google-chrome') or shutil.which('google-chrome-stable'):
                chrome_options.binary_location = shutil.which('google-chrome') or shutil.which('google-chrome-stable')
                logger.info("Using system Google Chrome")
                service = Service(ChromeDriverManager().install())
                driver = webdriver.Chrome(service=service, options=chrome_options)
            
            else:
                # Fallback to webdriver-manager (for local development)
                logger.info("Using ChromeDriverManager for driver setup")
                service = Service(ChromeDriverManager().install())
                driver = webdriver.Chrome(service=service, options=chrome_options)
                
        except Exception as e:
            logger.warning(f"Failed to setup Chrome driver: {e}")
            # Last resort fallback
            try:
                service = Service()  # Use system PATH
                driver = webdriver.Chrome(service=service, options=chrome_options)
            except Exception as e2:
                logger.error(f"All Chrome driver setup methods failed: {e2}")
                raise
        
        # Configure timeouts
        driver.implicitly_wait(Config.IMPLICIT_WAIT)
        driver.set_page_load_timeout(Config.PAGE_LOAD_TIMEOUT)
        
        # Execute script to remove webdriver property (if JavaScript is enabled)
        try:
            driver.execute_script("Object.defineProperty(navigator, 'webdriver', {get: () => undefined})")
        except Exception:
            # Ignore if JavaScript is disabled
            pass
        
        return driver
    
    def get_page_content_selenium(self, url: str, wait_for_element: str = None) -> BeautifulSoup:
        """Get page content using Selenium"""
        # Lazy imports used only when Selenium path is chosen
        from selenium.webdriver.common.by import By
        from selenium.webdriver.support.ui import WebDriverWait
        from selenium.webdriver.support import expected_conditions as EC
        from selenium.common.exceptions import TimeoutException
        
        try:
            if not self.driver:
                self.driver = self.setup_selenium_driver()
            
            logger.info(f"Loading page with Selenium: {url}")
            self.driver.get(url)
            
            # Wait for specific element if provided
            if wait_for_element:
                wait = WebDriverWait(self.driver, Config.IMPLICIT_WAIT)
                wait.until(EC.presence_of_element_located((By.CSS_SELECTOR, wait_for_element)))
            
            # Small delay to ensure page is fully loaded
            time.sleep(2)
            
            # Get page source and parse with BeautifulSoup
            page_source = self.driver.page_source
            soup = BeautifulSoup(page_source, 'html.parser')
            
            logger.info(f"Successfully loaded page: {url}")
            return soup
            
        except TimeoutException:
            logger.error(f"Timeout loading page: {url}")
            raise
        except Exception as e:
            logger.error(f"Error loading page {url}: {str(e)}")
            raise
    
    def get_page_content_requests(self, url: str) -> BeautifulSoup:
        """Get page content using requests (for simple pages)"""
        try:
            logger.info(f"Loading page with requests: {url}")
            response = self.session.get(url, timeout=Config.REQUEST_TIMEOUT)
            response.raise_for_status()
            
            soup = BeautifulSoup(response.content, 'html.parser')
            logger.info(f"Successfully loaded page: {url}")
            return soup
            
        except requests.RequestException as e:
            logger.error(f"Error loading page {url}: {str(e)}")
            raise
    
    def close_driver(self):
        """Close Selenium driver"""
        if self.driver:
            self.driver.quit()
            self.driver = None
    
    def scrape_resort_data(self) -> Dict[str, Any]:
        """Main scraping method - orchestrates the entire scraping process"""
        start_time = time.time()
        logger.info(f"Starting scrape for {self.resort_name}")
        
        try:
            # Get page content
            soup = self.get_page_content()
            
            # Extract data using abstract methods
            runs_data = self.extract_ski_runs(soup)
            lifts_data = self.extract_ski_lifts(soup)
            conditions_data = self.extract_conditions(soup)
            
            # Store data in database
            if runs_data:
                self.db.store_ski_runs(self.resort_id, runs_data)
            
            if lifts_data:
                self.db.store_ski_lifts(self.resort_id, lifts_data)
            
            if conditions_data:
                self.db.store_resort_conditions(self.resort_id, conditions_data)
            
            # Log successful scrape
            self.db.log_scraping_attempt(
                self.resort_id, 
                'full_scrape', 
                'success',
                len(runs_data) if runs_data else 0,
                len(lifts_data) if lifts_data else 0
            )
            
            duration = time.time() - start_time
            logger.info(f"Scrape completed for {self.resort_name} in {duration:.2f}s")
            logger.info(f"Found {len(runs_data) if runs_data else 0} runs, {len(lifts_data) if lifts_data else 0} lifts")
            
            return {
                'success': True,
                'runs_found': len(runs_data) if runs_data else 0,
                'lifts_found': len(lifts_data) if lifts_data else 0,
                'duration': duration
            }
            
        except Exception as e:
            error_msg = str(e)
            logger.error(f"Error scraping {self.resort_name}: {error_msg}")
            
            # Log failed scrape
            self.db.log_scraping_attempt(
                self.resort_id, 
                'full_scrape', 
                'error',
                error_message=error_msg
            )
            
            return {
                'success': False,
                'error': error_msg,
                'duration': time.time() - start_time
            }
        
        finally:
            self.close_driver()
    
    @abstractmethod
    def get_page_content(self) -> BeautifulSoup:
        """Get the main page content - must be implemented by subclasses"""
        pass
    
    @abstractmethod
    def extract_ski_runs(self, soup: BeautifulSoup) -> List[Dict[str, Any]]:
        """Extract ski run data from the page - must be implemented by subclasses"""
        pass
    
    @abstractmethod
    def extract_ski_lifts(self, soup: BeautifulSoup) -> List[Dict[str, Any]]:
        """Extract ski lift data from the page - must be implemented by subclasses"""
        pass
    
    @abstractmethod
    def extract_conditions(self, soup: BeautifulSoup) -> Optional[Dict[str, Any]]:
        """Extract weather/conditions data from the page - must be implemented by subclasses"""
        pass
    
    def _resolve_css_variable_to_rgb(self, var_name: str) -> Optional[str]:
        """Resolve a CSS variable (e.g., --color-np-greenfluor) to a computed rgb(...) string using Selenium."""
        if not self.driver:
            return None
        try:
            script = """
                const varName = arguments[0];
                const el = document.createElement('div');
                el.style.color = `var(${varName})`;
                document.body.appendChild(el);
                const resolved = getComputedStyle(el).color;
                el.remove();
                return resolved && resolved.trim();
            """
            color = self.driver.execute_script(script, var_name)
            return color.strip().lower() if color else None
        except Exception:
            return None
    
    def _get_neighbor_icon_color_by_text(self, name_text: str) -> Optional[str]:
        """Given visible text (lift/run name), find a nearby SVG icon and return its computed color/fill as rgb/rgba string."""
        if not self.driver:
            return None
        try:
            from selenium.webdriver.common.by import By
            from selenium.common.exceptions import NoSuchElementException
            xpath = f"//*[contains(normalize-space(.), \"{name_text}\")]"
            elements = self.driver.find_elements(By.XPATH, xpath)
            container = None
            for el in elements:
                try:
                    if el.is_displayed():
                        container = el
                        break
                except Exception:
                    continue
            if not container:
                return None
            try:
                row = container.find_element(By.XPATH, ".//ancestor::*[self::div or self::li or self::tr][.//svg][1]")
            except NoSuchElementException:
                row = container
            try:
                svg = row.find_element(By.CSS_SELECTOR, "svg")
            except NoSuchElementException:
                try:
                    svg = container.find_element(By.XPATH, "following::svg[1]")
                except NoSuchElementException:
                    return None
            script = """
                const svg = arguments[0];
                function getColor(el) {
                  const props = ['fill','color','stroke','background-color'];
                  const cs = getComputedStyle(el);
                  for (const p of props) {
                    const v = cs.getPropertyValue(p);
                    if (v && v.trim() && v.trim() !== 'none' && v.trim() !== 'rgba(0, 0, 0, 0)') return v.trim();
                  }
                  return '';
                }
                let c = getColor(svg);
                if (!c) {
                  const child = svg.querySelector('path,circle,rect,polygon,line,ellipse');
                  if (child) c = getColor(child);
                }
                return c || null;
            """
            icon_color = self.driver.execute_script(script, svg)
            return icon_color.strip().lower() if icon_color else None
        except Exception:
            return None
    
    def _status_from_icon_color(self, icon_color: str, green_rgb: Optional[str], red_rgb: Optional[str]) -> str:
        """Compare icon color to resolved green/red and return 'open'/'closed'/'unknown'."""
        if not icon_color:
            return 'unknown'
        try:
            norm_icon = self._normalize_rgb_like(icon_color)
            norm_green = self._normalize_rgb_like(green_rgb) if green_rgb else None
            norm_red = self._normalize_rgb_like(red_rgb) if red_rgb else None
            if norm_green and norm_icon == norm_green:
                return 'open'
            if norm_red and norm_icon == norm_red:
                return 'closed'
            return 'unknown'
        except Exception:
            return 'unknown'
    
    def _normalize_rgb_like(self, value: Optional[str]) -> Optional[str]:
        """Normalize rgb/rgba strings to a canonical 'rgb(r,g,b)' without spaces; hex values pass through lowercased."""
        if not value:
            return None
        v = value.strip().lower()
        if v.startswith('rgba(') or v.startswith('rgb('):
            try:
                nums = v[v.find('(')+1:v.find(')')].split(',')
                r = int(float(nums[0].strip()))
                g = int(float(nums[1].strip()))
                b = int(float(nums[2].strip()))
                return f"rgb({r},{g},{b})"
            except Exception:
                return v
        return v
    
    def __del__(self):
        """Cleanup when scraper is destroyed"""
        self.close_driver() 