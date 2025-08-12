import React, { useState, useEffect } from 'react';
import ReactDOM from 'react-dom';
import axios from 'axios';

const HeatmapDashboard = ({ className = "", style = {} }) => {
  const [heatmapData, setHeatmapData] = useState({});
  const [maxPlays, setMaxPlays] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tooltip, setTooltip] = useState({ show: false, x: 0, y: 0, content: '' });

  useEffect(() => {
    fetchHeatmapData();
  }, []);

  const fetchHeatmapData = async () => {
    setLoading(true);
    setError('');
    try {
      // Detect user's timezone, default to MST if not available
      let userTimezone = 'America/Denver'; // Default to MST
      
      try {
        // Try to get the user's timezone
        userTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Denver';
      } catch (e) {
        console.warn('Could not detect user timezone, using MST');
      }
      
      const response = await axios.get('/api/heatmap-data', {
        params: { timezone: userTimezone }
      });
      const data = response.data.data || {};
      setHeatmapData(data);
      
      // Find max plays for color scaling
      const plays = Object.values(data);
      setMaxPlays(Math.max(...plays, 1));
    } catch (error) {
      console.error('Error fetching heatmap data:', error);
      setError('Failed to load heatmap data');
    } finally {
      setLoading(false);
    }
  };

  // Generate 7x52 grid for the previous 52 weeks from today
  const generateHeatmapGrid = () => {
    const today = new Date();
    
    // Find the Monday of the current week
    const currentWeekMonday = new Date(today);
    const todayDay = today.getDay();
    const daysToMonday = todayDay === 0 ? 6 : todayDay - 1; // Sunday = 0, so 6 days back to Monday
    currentWeekMonday.setDate(today.getDate() - daysToMonday);
    
    // Calculate start date as 51 weeks before the current week's Monday
    // This gives us 52 weeks total including the current week
    const gridStartDate = new Date(currentWeekMonday);
    gridStartDate.setDate(currentWeekMonday.getDate() - (51 * 7));
    
    const grid = [];
    const currentDate = new Date(gridStartDate);
    
    // Create 52 weeks
    for (let week = 0; week < 52; week++) {
      const weekData = [];
      
      // Create 7 days for each week
      for (let day = 0; day < 7; day++) {
        // Format date as YYYY-MM-DD using local date components (avoid UTC conversion)
        const year = currentDate.getFullYear();
        const month = String(currentDate.getMonth() + 1).padStart(2, '0');
        const dayOfMonth = String(currentDate.getDate()).padStart(2, '0');
        const dateStr = `${year}-${month}-${dayOfMonth}`;
        
        const playCount = heatmapData[dateStr] || 0;
        const isWithinRange = currentDate <= today;
        
        weekData.push({
          date: new Date(currentDate),
          dateStr,
          playCount,
          isWithinRange
        });
        
        currentDate.setDate(currentDate.getDate() + 1);
      }
      
      grid.push(weekData);
    }
    
    return grid;
  };

  // Get color intensity based on play count
  const getColorIntensity = (playCount) => {
    if (playCount === 0) return 0;
    if (maxPlays <= 1) return 4;
    
    const intensity = Math.ceil((playCount / maxPlays) * 4);
    return Math.min(intensity, 4);
  };

  // Get color class based on intensity
  const getColorClass = (playCount) => {
    const intensity = getColorIntensity(playCount);
    return `heatmap-cell-${intensity}`;
  };

  // Handle tooltip show/hide
  const handleMouseEnter = (event, day) => {
    // Use the same dateStr as data lookup, plus day of week for readability
    const dayOfWeek = day.date.toLocaleDateString('en-US', { weekday: 'short' });
    const playText = day.playCount === 1 ? 'play' : 'plays';
    
    setTooltip({
      show: true,
      x: event.clientX,
      y: event.clientY - 30,
      content: `${day.dateStr} (${dayOfWeek}): ${day.playCount} ${playText}`
    });
  };

  const handleMouseLeave = () => {
    setTooltip({ show: false, x: 0, y: 0, content: '' });
  };

  // Generate month labels for the grid
  const generateMonthLabels = () => {
    const monthLabels = [];
    const today = new Date();
    const startDate = new Date(today);
    startDate.setDate(today.getDate() - (52 * 7 - 1)); // 52 weeks ago
    
    const currentDate = new Date(startDate);
    let lastMonth = -1;
    
    for (let week = 0; week < 52; week++) {
      const month = currentDate.getMonth();
      if (month !== lastMonth && currentDate.getDate() <= 7) { // First week of month
        monthLabels.push({
          week,
          label: currentDate.toLocaleDateString('en-US', { month: 'short' }),
          year: currentDate.getFullYear()
        });
      }
      lastMonth = month;
      currentDate.setDate(currentDate.getDate() + 7);
    }
    
    return monthLabels;
  };

  const dayLabels = ['Mon', '', 'Wed', '', 'Fri', '', 'Sun'];

  if (loading) {
    return (
      <div className={`card ${className}`} style={style}>
        <div className="card-header">
          <h2>🎵 Listening Heatmap</h2>
        </div>
        <div className="loading" style={{ padding: '40px', textAlign: 'center' }}>
          <h4>Loading your listening heatmap...</h4>
        </div>
      </div>
    );
  }

  const grid = generateHeatmapGrid();
  const totalPlays = Object.values(heatmapData).reduce((sum, count) => sum + count, 0);

  return (
    <div className={`card ${className}`} style={style}>
      <div className="card-header">
        <h2>🎵 Listening Heatmap</h2>
        <p style={{ color: '#b3b3b3', fontSize: '14px', margin: '5px 0 0 0' }}>
          {totalPlays} plays in the last 52 weeks • {Object.keys(heatmapData).length} active days
        </p>
      </div>
      
      {error && <div className="error">{error}</div>}
      
      <div className="heatmap-container">
        <div className="heatmap-wrapper">
          {/* Month labels */}
          <div className="month-labels">
            {generateMonthLabels().map((monthData, index) => (
              <div key={`${monthData.label}-${monthData.year}-${index}`} className="month-label" style={{
                position: 'absolute',
                left: `${monthData.week * 15}px` // 14px cell + 1px gap = 15px per week
              }}>
                {monthData.label}
              </div>
            ))}
          </div>

          {/* Day labels */}
          <div className="day-labels">
            {dayLabels.map((day, index) => (
              <div key={index} className="day-label" style={{ gridRow: index + 2 }}>
                {day}
              </div>
            ))}
          </div>

          {/* Heatmap grid */}
          <div className="heatmap-grid">
            {grid.map((week, weekIndex) => (
              <div key={weekIndex} className="heatmap-week">
                {week.map((day, dayIndex) => (
                  <div
                    key={`${weekIndex}-${dayIndex}`}
                    className={`heatmap-cell ${getColorClass(day.playCount)} ${!day.isWithinRange ? 'out-of-range' : ''}`}
                    onMouseEnter={(e) => handleMouseEnter(e, day)}
                    onMouseLeave={handleMouseLeave}
                  />
                ))}
              </div>
            ))}
          </div>
        </div>

        {/* Legend */}
        <div className="heatmap-legend">
          <span>Less</span>
          <div className="legend-colors">
            <div className="heatmap-cell heatmap-cell-0" />
            <div className="heatmap-cell heatmap-cell-1" />
            <div className="heatmap-cell heatmap-cell-2" />
            <div className="heatmap-cell heatmap-cell-3" />
            <div className="heatmap-cell heatmap-cell-4" />
          </div>
          <span>More</span>
        </div>
      </div>

      {/* Tooltip - rendered at document.body level to avoid CSS conflicts */}
      {tooltip.show && ReactDOM.createPortal(
        <div 
          style={{
            position: 'fixed',
            left: `${tooltip.x}px`,
            top: `${tooltip.y}px`,
            transform: 'translateX(-50%)',
            zIndex: 10000,
            pointerEvents: 'none',
            backgroundColor: 'rgba(0, 0, 0, 0.9)',
            color: 'white',
            padding: '8px 12px',
            borderRadius: '6px',
            fontSize: '12px',
            fontWeight: '500',
            whiteSpace: 'nowrap',
            boxShadow: '0 4px 12px rgba(0, 0, 0, 0.3)',
            border: '1px solid rgba(255, 255, 255, 0.1)'
          }}
        >
          {tooltip.content}
        </div>,
        document.body
      )}
    </div>
  );
};

export default HeatmapDashboard; 