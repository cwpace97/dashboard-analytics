import React, { useState, useEffect } from 'react';
import ReactDOM from 'react-dom';
import axios from 'axios';

const SpatialHeatmap = ({ className = "", style = {}, timeRange = "medium_term" }) => {
  const [heatmapData, setHeatmapData] = useState({});
  const [maxPlays, setMaxPlays] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tooltip, setTooltip] = useState({ show: false, x: 0, y: 0, content: '' });

  // Day and hour labels
  const dayLabels = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const hourLabels = Array.from({ length: 24 }, (_, i) => `${i.toString().padStart(2, '0')}:00`);

  useEffect(() => {
    fetchSpatialHeatmapData();
  }, [timeRange]);

  const fetchSpatialHeatmapData = async () => {
    setLoading(true);
    setError('');
    try {
      // Detect user's timezone, default to MST if not available
      let userTimezone = 'America/Denver';
      
      try {
        userTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Denver';
      } catch (e) {
        console.warn('Could not detect user timezone, using MST');
      }
      
      const response = await axios.get('/api/spatial-heatmap-data', {
        params: { 
          timezone: userTimezone,
          time_range: timeRange
        }
      });
      
      const data = response.data.data || {};
      console.log('Spatial heatmap data received:', data);
      setHeatmapData(data);
      
      // Find max plays for color scaling
      let max = 0;
      Object.values(data).forEach(dayData => {
        Object.values(dayData).forEach(playCount => {
          max = Math.max(max, playCount);
        });
      });
      console.log('Max plays found:', max);
      setMaxPlays(max || 1);
    } catch (error) {
      console.error('Error fetching spatial heatmap data:', error);
      setError('Failed to load spatial heatmap data');
    } finally {
      setLoading(false);
    }
  };

  // Get color and opacity for a cell based on play count
  const getCellStyle = (dayOfWeek, hour) => {
    const playCount = heatmapData[dayOfWeek]?.[hour] || 0;
    
    if (playCount === 0) {
      return {
        backgroundColor: 'rgba(30, 41, 59, 0.3)', // Make it more visible for debugging
        boxShadow: 'none'
      };
    }

    // Calculate intensity (0-1)
    const intensity = Math.min(playCount / maxPlays, 1);
    
    // Create a fluid, gradient-like appearance
    const baseColor = `rgba(139, 69, 19, ${0.2 + intensity * 0.8})`; // Brown/orange gradient
    const glowColor = `rgba(255, 165, 0, ${intensity * 0.6})`; // Orange glow
    
    // Create multiple box-shadows for a more fluid, puddle-like effect
    const shadows = [
      `0 0 ${4 + intensity * 8}px ${glowColor}`,
      `inset 0 0 ${2 + intensity * 6}px rgba(255, 215, 0, ${intensity * 0.3})`,
      `0 ${1 + intensity * 2}px ${2 + intensity * 4}px rgba(139, 69, 19, ${intensity * 0.4})`
    ];

    return {
      backgroundColor: baseColor,
      boxShadow: shadows.join(', '),
      transform: `scale(${0.98 + intensity * 0.04})`,
      transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
      position: 'relative',
      zIndex: Math.floor(intensity * 10)
    };
  };

  const handleMouseEnter = (event, dayOfWeek, hour) => {
    const playCount = heatmapData[dayOfWeek]?.[hour] || 0;
    const rect = event.target.getBoundingClientRect();
    
    // Convert Sunday-first (0) to Monday-first for display
    const mondayFirstDay = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
    const dayName = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'][mondayFirstDay];
    
    setTooltip({
      show: true,
      x: rect.left + rect.width / 2,
      y: rect.top - 10,
      content: `${dayName} ${hour.toString().padStart(2, '0')}:00 - ${playCount} ${playCount === 1 ? 'play' : 'plays'}`
    });
  };

  const handleMouseLeave = () => {
    setTooltip({ show: false, x: 0, y: 0, content: '' });
  };

  if (loading) {
    return (
      <div className={`bg-slate-800 rounded-lg p-6 ${className}`} style={style}>
        <div className="flex items-center justify-center h-64">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-orange-500"></div>
          <span className="ml-3 text-slate-300">Loading spatial heatmap...</span>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className={`bg-slate-800 rounded-lg p-6 ${className}`} style={style}>
        <div className="text-center">
          <p className="text-red-400 mb-4">{error}</p>
          <button
            onClick={fetchSpatialHeatmapData}
            className="bg-orange-600 hover:bg-orange-700 text-white px-4 py-2 rounded-lg transition-colors"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className={`bg-slate-800 rounded-lg p-6 ${className}`} style={style}>
      <div className="mb-6">
        <h3 className="text-xl font-bold text-white mb-2">Listening Activity Heatmap</h3>
        <p className="text-slate-300 text-sm">
          Your music listening patterns by day of week and time of day
        </p>
      </div>

      <div className="overflow-x-auto">
        <div className="min-w-full">
          {/* Hour labels */}
          <div style={{ display: 'flex', marginBottom: '8px' }}>
            <div style={{ width: '48px' }}></div> {/* Space for day labels */}
            {hourLabels.map((hour, index) => (
              <div
                key={hour}
                style={{ 
                  flex: '1',
                  fontSize: '10px',
                  color: '#94a3b8',
                  textAlign: 'center',
                  minWidth: '12px',
                  display: index % 4 === 0 ? 'block' : 'none'
                }}
              >
                {hour.slice(0, 2)}
              </div>
            ))}
          </div>

          {/* Heatmap grid */}
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            {[1, 2, 3, 4, 5, 6, 0].map((dayOfWeek) => { // Monday first (1-6, then 0 for Sunday)
              return (
                <div key={dayOfWeek} style={{ display: 'flex', alignItems: 'center' }}>
                  {/* Day label */}
                  <div style={{ 
                    width: '48px', 
                    fontSize: '12px', 
                    color: '#94a3b8', 
                    textAlign: 'right', 
                    paddingRight: '8px' 
                  }}>
                    {dayLabels[dayOfWeek]}
                  </div>
                  
                  {/* Hour cells */}
                  <div style={{ display: 'flex', flex: '1' }}>
                    {Array.from({ length: 24 }, (_, hour) => (
                      <div
                        key={hour}
                        style={{
                          flex: '1',
                          height: '24px',
                          minWidth: '8px',
                          cursor: 'pointer',
                          ...getCellStyle(dayOfWeek, hour)
                        }}
                        onMouseEnter={(e) => handleMouseEnter(e, dayOfWeek, hour)}
                        onMouseLeave={handleMouseLeave}
                      />
                    ))}
                  </div>
                </div>
              );
            })}
          </div>

        </div>
      </div>

      {/* Tooltip */}
      {tooltip.show && ReactDOM.createPortal(
        <div
          style={{
            position: 'fixed',
            left: tooltip.x,
            top: tooltip.y,
            transform: 'translateX(-50%) translateY(-100%)',
            backgroundColor: '#0f172a',
            color: 'white',
            padding: '8px 12px',
            borderRadius: '6px',
            boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -1px rgba(0, 0, 0, 0.06)',
            fontSize: '14px',
            zIndex: 9999,
            pointerEvents: 'none',
            border: '1px solid #334155',
            whiteSpace: 'nowrap'
          }}
        >
          {tooltip.content}
          <div 
            style={{
              position: 'absolute',
              top: '100%',
              left: '50%',
              transform: 'translateX(-50%)',
              width: 0,
              height: 0,
              borderLeft: '4px solid transparent',
              borderRight: '4px solid transparent',
              borderTop: '4px solid #0f172a'
            }}
          />
        </div>,
        document.body
      )}
    </div>
  );
};

export default SpatialHeatmap; 