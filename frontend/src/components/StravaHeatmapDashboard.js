import React, { useState, useEffect } from 'react';
import ReactDOM from 'react-dom';
import axios from 'axios';

const StravaHeatmapDashboard = ({ className = "", style = {}, timeRange = "medium_term" }) => {
  const [heatmapData, setHeatmapData] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tooltip, setTooltip] = useState({ show: false, x: 0, y: 0, content: '' });
  const [sparklineMode, setSparklineMode] = useState('weekly'); // 'cumulative' or 'weekly'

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
      
      const response = await axios.get('/api/strava-heatmap-data', {
        params: { timezone: userTimezone }
      });
      const data = response.data.data || {};
      setHeatmapData(data);
    } catch (error) {
      console.error('Error fetching Strava heatmap data:', error);
      setError('Failed to load workout heatmap data');
    } finally {
      setLoading(false);
    }
  };


  const activityColors = {
    'Ride': '#3498db',       // Blue  
    'VirtualRide': '#3498db', // Blue
    'Run': '#e74c3c',        // Red
    'AlpineSki': '#87ceeb',  // Light Blue
    'Walk': '#d2b48c',       // Light Brown
    'Hike': '#8b4513',       // Brown
    'Workout': '#f39c12',    // Orange
    'StairStepper': '#d35400', // Dark Orange
    'RockClimbing': '#f39c12', // Light Orange
    'Golf': '#2ecc71',       // Green
    'Swim': '#9b59b6',       // Purple
    'default': '#34495e', // Dark gray for unknown activities
  };

  // Generate 7x52 grid for the previous 52 weeks from today
  const generateHeatmapGrid = () => {
    const today = new Date();
    
    // Find the Monday of the current week
    const currentWeekMonday = new Date(today);
    const todayDay = today.getDay();
    const daysToMonday = todayDay === 0 ? 6 : todayDay - 1;
    currentWeekMonday.setDate(today.getDate() - daysToMonday);
    
    // Calculate start date as 51 weeks before the current week's Monday
    const gridStartDate = new Date(currentWeekMonday);
    gridStartDate.setDate(currentWeekMonday.getDate() - (51 * 7));
    
    const grid = [];
    const currentDate = new Date(gridStartDate);
    
    // Create 52 weeks
    for (let week = 0; week < 52; week++) {
      const weekData = [];
      
      // Create 7 days for each week
      for (let day = 0; day < 7; day++) {
        // Format date as YYYY-MM-DD using local date components
        const year = currentDate.getFullYear();
        const month = String(currentDate.getMonth() + 1).padStart(2, '0');
        const dayOfMonth = String(currentDate.getDate()).padStart(2, '0');
        const dateStr = `${year}-${month}-${dayOfMonth}`;
        
        const dayData = heatmapData[dateStr] || { activities: [], count: 0 };
        const isWithinRange = currentDate <= today;
        
        weekData.push({
          date: new Date(currentDate),
          dateStr,
          activities: dayData.activities || [],
          count: dayData.count || 0,
          isWithinRange
        });
        
        currentDate.setDate(currentDate.getDate() + 1);
      }
      
      grid.push(weekData);
    }
    
    return grid;
  };

  // Get the primary activity color for a day (most frequent activity type)
  const getDayColor = (day) => {
    if (day.count === 0) return '#161b22'; // Dark background for no activities
    
    if (day.activities.length === 0) return activityColors.default;
    
    // Count activity types
    const activityCounts = {};
    day.activities.forEach(activity => {
      activityCounts[activity.type] = (activityCounts[activity.type] || 0) + 1;
    });
    
    // Find most common activity type
    const primaryActivity = Object.keys(activityCounts).reduce((a, b) => 
      activityCounts[a] > activityCounts[b] ? a : b
    );
    
    return activityColors[primaryActivity] || activityColors.default;
  };

  // Get opacity based on activity count (more activities = more opaque)
  const getOpacity = (count) => {
    if (count === 0) return 0.1;
    if (count === 1) return 0.4;
    if (count === 2) return 0.6;
    if (count === 3) return 0.8;
    return 1.0; // 4+ activities
  };

  // Handle tooltip show/hide
  const handleMouseEnter = (event, day) => {
    const dayOfWeek = day.date.toLocaleDateString('en-US', { weekday: 'short' });
    const activityText = day.count === 1 ? 'activity' : 'activities';
    
    let content = `${day.dateStr} (${dayOfWeek}): ${day.count} ${activityText}`;
    
    if (day.activities.length > 0) {
      const activityTypes = [...new Set(day.activities.map(a => a.type))];
      content += `\nTypes: ${activityTypes.join(', ')}`;
    }
    
    setTooltip({
      show: true,
      x: event.clientX,
      y: event.clientY - 30,
      content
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
    startDate.setDate(today.getDate() - (52 * 7 - 1));
    
    const currentDate = new Date(startDate);
    let lastMonth = -1;
    
    for (let week = 0; week < 52; week++) {
      const month = currentDate.getMonth();
      if (month !== lastMonth && currentDate.getDate() <= 7) {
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

  // Helper function to get time range label
  const getTimeRangeLabel = (range) => {
    switch (range) {
      case 'short_term': return 'Last 4 Weeks';
      case 'medium_term': return 'Last 6 Months';
      case 'long_term': return 'Last Year';
      case 'all_time': return 'All Time';
      default: return 'Last 6 Months';
    }
  };

  // Helper function to filter heatmap data based on time range
  const getFilteredHeatmapData = (data, timeRange) => {
    const today = new Date();
    let cutoffDate = new Date();

    switch (timeRange) {
      case 'short_term':
        cutoffDate.setDate(today.getDate() - 28); // 4 weeks
        break;
      case 'medium_term':
        cutoffDate.setMonth(today.getMonth() - 6); // 6 months
        break;
      case 'long_term':
        cutoffDate.setFullYear(today.getFullYear() - 1); // 1 year
        break;
      case 'all_time':
        return data; // Return all data
      default:
        cutoffDate.setMonth(today.getMonth() - 6); // Default to 6 months
    }

    // Filter data to only include dates within the time range
    const filtered = {};
    Object.entries(data).forEach(([dateStr, dayData]) => {
      const date = new Date(dateStr);
      if (date >= cutoffDate) {
        filtered[dateStr] = dayData;
      }
    });

    return filtered;
  };

  if (loading) {
    return (
      <div className={`card ${className}`} style={style}>
        <div className="card-header">
          <h2>🏃‍♂️ Activity Heatmap</h2>
        </div>
        <div className="loading" style={{ padding: '40px', textAlign: 'center' }}>
          <h4>Loading your activity heatmap...</h4>
        </div>
      </div>
    );
  }

  const grid = generateHeatmapGrid();
  const totalActivities = Object.values(heatmapData).reduce((sum, day) => sum + (day.count || 0), 0);
  const activeDays = Object.keys(heatmapData).filter(date => heatmapData[date].count > 0).length;

  return (
    <div className={`card ${className}`} style={style}>
      <div className="card-header">
        <h2>🏃‍♂️ Activity Heatmap</h2>
        <p style={{ color: '#b3b3b3', fontSize: '14px', margin: '5px 0 0 0' }}>
          {totalActivities} activities in the last 52 weeks • {activeDays} active days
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
                left: `${monthData.week * 15}px`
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
                    className={`heatmap-cell ${!day.isWithinRange ? 'out-of-range' : ''}`}
                    style={{
                      backgroundColor: getDayColor(day),
                      opacity: getOpacity(day.count)
                    }}
                    onMouseEnter={(e) => handleMouseEnter(e, day)}
                    onMouseLeave={handleMouseLeave}
                  />
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Activity Statistics - Above heatmap */}
      <div style={{ 
        textAlign: 'center', 
        marginBottom: '30px',
        padding: '20px',
        background: 'rgba(255, 255, 255, 0.4)',
        borderRadius: '15px'
      }}>
        <div style={{ 
          display: 'flex', 
          alignItems: 'center', 
          justifyContent: 'space-between',
          margin: '0 0 15px 0'
        }}>
          <h3 style={{ margin: '0', color: '#fc4c02', fontSize: '18px' }}>
            📊 Activity Breakdown - {getTimeRangeLabel(timeRange)}
          </h3>
          
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ fontSize: '12px', color: '#666' }}>Trend:</span>
            <button
              onClick={() => setSparklineMode(sparklineMode === 'cumulative' ? 'weekly' : 'cumulative')}
              style={{
                background: 'rgba(255, 255, 255, 0.8)',
                border: '1px solid #ddd',
                borderRadius: '20px',
                padding: '4px 12px',
                fontSize: '11px',
                cursor: 'pointer',
                transition: 'all 0.2s ease',
                color: '#fc4c02',
                fontWeight: '500'
              }}
              onMouseOver={(e) => e.target.style.background = 'rgba(252, 76, 2, 0.1)'}
              onMouseOut={(e) => e.target.style.background = 'rgba(255, 255, 255, 0.8)'}
            >
              {sparklineMode === 'cumulative' ? 'Total Accumulating' : 'Weekly Totals'}
            </button>
          </div>
        </div>
        <div style={{ 
          maxWidth: '90%',
          margin: '0 auto'
        }}>
          {(() => {
            // Filter heatmap data based on time range
            const filteredData = getFilteredHeatmapData(heatmapData, timeRange);
            
                        // Calculate detailed activity stats and sparkline data from filtered data
            const activityStats = {};
            const cumulativeData = {};
            const weeklyData = {};
            
            // First, collect all activities with dates and sort them chronologically
            const allActivities = [];
            Object.entries(filteredData).forEach(([dateStr, day]) => {
              if (day.activities) {
                day.activities.forEach(activity => {
                  let activityDate;
                  try {
                    activityDate = new Date(activity.start_date_local);
                    if (isNaN(activityDate.getTime())) {
                      activityDate = new Date(activity.start_date_local.replace(' ', 'T'));
                    }
                  } catch (e) {
                    activityDate = new Date(dateStr);
                  }
                  
                  if (activityDate && !isNaN(activityDate.getTime())) {
                    allActivities.push({
                      ...activity,
                      date: activityDate,
                      dateStr: dateStr
                    });
                  }
                });
              }
            });
            
            // Sort activities by date
            allActivities.sort((a, b) => a.date - b.date);
            
            // Calculate time period boundaries for weekly data
            const today = new Date();
            let startDate = new Date();
            
            switch (timeRange) {
              case 'short_term':
                startDate.setDate(today.getDate() - 28); // 4 weeks
                break;
              case 'medium_term':
                startDate.setMonth(today.getMonth() - 6); // 6 months
                break;
              case 'long_term':
                startDate.setFullYear(today.getFullYear() - 1); // 1 year
                break;
              case 'all_time':
                startDate = allActivities.length > 0 ? new Date(allActivities[0].date) : new Date();
                break;
              default:
                startDate.setMonth(today.getMonth() - 6);
            }
            
            // Initialize weekly buckets
            const getWeekKey = (date) => {
              const weekStart = new Date(date);
              weekStart.setDate(date.getDate() - date.getDay()); // Start of week (Sunday)
              return weekStart.toISOString().split('T')[0];
            };
            
            // Calculate cumulative and weekly data for each activity type
            allActivities.forEach(activity => {
              if (!activityStats[activity.type]) {
                activityStats[activity.type] = {
                  count: 0,
                  totalDistance: 0,
                  totalTime: 0,
                  lastDate: null
                };
                cumulativeData[activity.type] = [];
                weeklyData[activity.type] = {};
              }
              
              const stats = activityStats[activity.type];
              stats.count++;
              stats.totalDistance += (activity.distance || 0);
              stats.totalTime += (activity.moving_time || 0);
              
              // Track the most recent activity date
              if (!stats.lastDate || activity.date > stats.lastDate) {
                stats.lastDate = activity.date;
              }
              
              // Add cumulative data point
              cumulativeData[activity.type].push({
                date: activity.date,
                cumulativeTime: stats.totalTime
              });
              
              // Add to weekly data
              const weekKey = getWeekKey(activity.date);
              if (!weeklyData[activity.type][weekKey]) {
                weeklyData[activity.type][weekKey] = 0;
              }
              weeklyData[activity.type][weekKey] += (activity.moving_time || 0);
            });
            
            // Convert weekly data to array format for sparklines
            const weeklySparklineData = {};
            Object.keys(weeklyData).forEach(activityType => {
              const weeks = weeklyData[activityType];
              const weekArray = [];
              
              // Create weekly points from start date to today
              const currentWeek = new Date(startDate);
              while (currentWeek <= today) {
                const weekKey = getWeekKey(currentWeek);
                const weekTime = weeks[weekKey] || 0;
                
                weekArray.push({
                  date: new Date(currentWeek),
                  weeklyTime: weekTime
                });
                
                currentWeek.setDate(currentWeek.getDate() + 7);
              }
              
              weeklySparklineData[activityType] = weekArray;
            });

            // Helper functions for formatting
            const formatTime = (seconds) => {
              if (seconds < 3600) {
                return `${Math.round(seconds / 60)}m`;
              }
              const hours = Math.floor(seconds / 3600);
              const minutes = Math.round((seconds % 3600) / 60);
              return minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`;
            };

                         const formatDistance = (meters) => {
               if (!meters) return '0 mi';
               const miles = (meters * 0.000621371).toFixed(1);
               return `${miles} mi`;
             };

                         const formatDate = (date) => {
               if (!date) return 'Unknown';
               const now = new Date();
               const diffTime = now - date;
               const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));
               
               if (diffDays === 0) return 'Today';
               if (diffDays === 1) return 'Yesterday';
               if (diffDays < 7) return `${diffDays} days ago`;
               if (diffDays < 30) return `${Math.floor(diffDays / 7)} weeks ago`;
               if (diffDays < 365) return `${Math.floor(diffDays / 30)} months ago`;
               return `${Math.floor(diffDays / 365)} years ago`;
             };

             // Sparkline component
             const Sparkline = ({ data, width = 80, height = 30, color = '#666', timeRange, mode = 'cumulative' }) => {
               if (!data || data.length < 1) {
                 return (
                   <div style={{ width, height, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                     <span style={{ fontSize: '10px', color: '#999' }}>No trend</span>
                   </div>
                 );
               }

               // Calculate the time period boundaries
               const today = new Date();
               let startDate = new Date();
               
               switch (timeRange) {
                 case 'short_term':
                   startDate.setDate(today.getDate() - 28); // 4 weeks
                   break;
                 case 'medium_term':
                   startDate.setMonth(today.getMonth() - 6); // 6 months
                   break;
                 case 'long_term':
                   startDate.setFullYear(today.getFullYear() - 1); // 1 year
                   break;
                 case 'all_time':
                   // For all time, use the earliest activity date
                   startDate = new Date(Math.min(...data.map(d => d.date.getTime())));
                   break;
                 default:
                   startDate.setMonth(today.getMonth() - 6); // Default to 6 months
               }

               const totalTimeSpan = today.getTime() - startDate.getTime();
               
               // Determine value field and range based on mode
               const valueField = mode === 'cumulative' ? 'cumulativeTime' : 'weeklyTime';
               const values = data.map(d => d[valueField] || 0);
               const maxTime = Math.max(...values);
               const minTime = mode === 'cumulative' ? 0 : Math.min(...values); // Weekly can start from min value
               const timeValueRange = maxTime - minTime || 1;

               // Create points mapped to the full time period
               let points = [];
               
               if (mode === 'cumulative') {
                 // Add starting point at time period start for cumulative
                 points.push(`5,${height - 5}`);
                 
                 data.forEach(d => {
                   const timePosition = (d.date.getTime() - startDate.getTime()) / totalTimeSpan;
                   const x = timePosition * (width - 10) + 5;
                   const y = height - 5 - ((d.cumulativeTime - minTime) / timeValueRange) * (height - 10);
                   points.push(`${x},${y}`);
                 });

                 // Add ending point at current time if the last activity wasn't today
                 const lastActivity = data[data.length - 1];
                 if (lastActivity && lastActivity.date.getTime() < today.getTime() - (24 * 60 * 60 * 1000)) {
                   const finalY = height - 5 - ((lastActivity.cumulativeTime - minTime) / timeValueRange) * (height - 10);
                   points.push(`${width - 5},${finalY}`);
                 }
               } else {
                 // Weekly mode - create bar-like visualization
                 data.forEach(d => {
                   const timePosition = (d.date.getTime() - startDate.getTime()) / totalTimeSpan;
                   const x = timePosition * (width - 10) + 5;
                   const y = height - 5 - ((d.weeklyTime - minTime) / timeValueRange) * (height - 10);
                   points.push(`${x},${y}`);
                 });
               }

               return (
                 <div style={{ width, height }}>
                   <svg width={width} height={height} style={{ display: 'block' }}>
                     <polyline
                       fill="none"
                       stroke={color}
                       strokeWidth="1.5"
                       points={points.join(' ')}
                     />
                   </svg>
                   <div style={{ 
                     fontSize: '9px', 
                     color: '#999', 
                     textAlign: 'center', 
                     marginTop: '2px',
                     lineHeight: '1'
                   }}>
                     trend line
                   </div>
                 </div>
               );
             };

            // Calculate total stats across all activity types
            const totalStats = {
              count: 0,
              totalDistance: 0,
              totalTime: 0,
              lastDate: null
            };
            
            // Calculate combined sparkline data for all activities
            const totalCumulativeData = [];
            const totalWeeklyData = {};
            
            // Aggregate stats from all activity types
            Object.values(activityStats).forEach(stats => {
              totalStats.count += stats.count;
              totalStats.totalDistance += stats.totalDistance;
              totalStats.totalTime += stats.totalTime;
              
              // Track the most recent activity date across all types
              if (!totalStats.lastDate || (stats.lastDate && stats.lastDate > totalStats.lastDate)) {
                totalStats.lastDate = stats.lastDate;
              }
            });
            
            // Create combined sparkline data by merging all activity data
            allActivities.forEach(activity => {
              // Add to total cumulative data
              const existingPoint = totalCumulativeData.find(point => 
                Math.abs(point.date.getTime() - activity.date.getTime()) < 1000 * 60 * 60 * 24 // Same day
              );
              
              if (existingPoint) {
                existingPoint.cumulativeTime += (activity.moving_time || 0);
              } else {
                // Calculate cumulative time up to this point
                const cumulativeTime = allActivities
                  .filter(a => a.date <= activity.date)
                  .reduce((sum, a) => sum + (a.moving_time || 0), 0);
                
                totalCumulativeData.push({
                  date: activity.date,
                  cumulativeTime: cumulativeTime
                });
              }
              
              // Add to total weekly data
              const weekKey = getWeekKey(activity.date);
              if (!totalWeeklyData[weekKey]) {
                totalWeeklyData[weekKey] = 0;
              }
              totalWeeklyData[weekKey] += (activity.moving_time || 0);
            });
            
            // Sort cumulative data by date
            totalCumulativeData.sort((a, b) => a.date - b.date);
            
            // Convert total weekly data to array format for sparklines
            const totalWeeklySparklineData = [];
            const currentWeek = new Date(startDate);
            while (currentWeek <= today) {
              const weekKey = getWeekKey(currentWeek);
              const weekTime = totalWeeklyData[weekKey] || 0;
              
              totalWeeklySparklineData.push({
                date: new Date(currentWeek),
                weeklyTime: weekTime
              });
              
              currentWeek.setDate(currentWeek.getDate() + 7);
            }

            // Create activities list with total group first, then sorted individual activities
            const activitiesList = [];
            
            // Add total group if there are any activities
            if (totalStats.count > 0) {
              const avgTime = totalStats.totalTime / totalStats.count;
              const avgDistance = totalStats.totalDistance / totalStats.count;
              
              activitiesList.push(
                <div key="total" style={{ 
                  display: 'flex',
                  alignItems: 'center',
                  gap: '15px',
                  padding: '15px 20px',
                  marginBottom: '15px',
                  background: 'rgba(0, 0, 0, 0.8)',
                  borderRadius: '12px',
                  border: '2px solid #000000',
                  boxShadow: '0 4px 12px rgba(0,0,0,0.3)'
                }}>
                  {/* Color indicator - black */}
                  <div style={{ 
                    width: '24px', 
                    height: '24px', 
                    backgroundColor: '#000000', 
                    borderRadius: '6px',
                    boxShadow: '0 2px 4px rgba(0,0,0,0.4)',
                    flexShrink: 0
                  }} />
                  
                  {/* Activity name */}
                  <div style={{ 
                    fontSize: '16px', 
                    fontWeight: 'bold',
                    color: '#ffffff',
                    minWidth: '120px',
                    flexShrink: 0
                  }}>
                    TOTAL
                  </div>
                  
                  {/* Spacer to push data to the right */}
                  <div style={{ flex: 1 }} />
                  
                  {/* Data container - grouped on the right */}
                  <div style={{ 
                    display: 'flex',
                    alignItems: 'center',
                    gap: '25px',
                    fontSize: '12px',
                    color: '#cccccc'
                  }}>
                    <div style={{ textAlign: 'center', minWidth: '70px' }}>
                      <div style={{ fontWeight: 'bold', color: '#ffffff', fontSize: '14px' }}>{totalStats.count}</div>
                      <div>activities</div>
                    </div>
                    
                    <div style={{ textAlign: 'center', minWidth: '90px' }}>
                      <div style={{ fontWeight: 'bold', color: '#ffffff', fontSize: '14px' }}>{formatTime(totalStats.totalTime)}</div>
                      <div>total time</div>
                      <div style={{ color: '#aaaaaa', fontSize: '11px' }}>({formatTime(avgTime)} avg)</div>
                    </div>
                    
                    <div style={{ textAlign: 'center', minWidth: '90px' }}>
                      <div style={{ fontWeight: 'bold', color: '#ffffff', fontSize: '14px' }}>{formatDistance(totalStats.totalDistance)}</div>
                      <div>total distance</div>
                      <div style={{ color: '#aaaaaa', fontSize: '11px' }}>({formatDistance(avgDistance)} avg)</div>
                    </div>
                    
                    <div style={{ textAlign: 'center', minWidth: '90px' }}>
                      <div style={{ fontWeight: 'bold', color: '#ffffff', fontSize: '14px' }}>{formatDate(totalStats.lastDate)}</div>
                      <div>last activity</div>
                    </div>
                    
                    <Sparkline 
                      data={sparklineMode === 'cumulative' ? totalCumulativeData : totalWeeklySparklineData} 
                      color="#ffffff"
                      width={80}
                      height={30}
                      timeRange={timeRange}
                      mode={sparklineMode}
                    />
                  </div>
                </div>
              );
            }
            
            // Add individual activity types, sorted by count (descending)
            activitiesList.push(...Object.entries(activityStats)
              .sort(([,a], [,b]) => b.count - a.count)
              .map(([type, stats]) => {
                const avgTime = stats.count > 0 ? stats.totalTime / stats.count : 0;
                const avgDistance = stats.count > 0 ? stats.totalDistance / stats.count : 0;
                
                                 return (
                   <div key={type} style={{ 
                     display: 'flex',
                     alignItems: 'center',
                     gap: '15px',
                     padding: '15px 20px',
                     marginBottom: '10px',
                     background: 'rgba(255, 255, 255, 0.6)',
                     borderRadius: '12px',
                     border: `2px solid ${activityColors[type] || activityColors.default}40`,
                     boxShadow: '0 2px 8px rgba(0,0,0,0.1)'
                   }}>
                     {/* Color indicator */}
                     <div style={{ 
                       width: '24px', 
                       height: '24px', 
                       backgroundColor: activityColors[type] || activityColors.default, 
                       borderRadius: '6px',
                       boxShadow: '0 2px 4px rgba(0,0,0,0.2)',
                       flexShrink: 0
                     }} />
                     
                     {/* Activity name */}
                     <div style={{ 
                       fontSize: '16px', 
                       fontWeight: 'bold',
                       color: '#2d1810',
                       minWidth: '120px',
                       flexShrink: 0
                     }}>
                       {type}
                     </div>
                     
                     {/* Spacer to push data to the right */}
                     <div style={{ flex: 1 }} />
                     
                     {/* Data container - grouped on the right */}
                     <div style={{ 
                       display: 'flex',
                       alignItems: 'center',
                       gap: '25px',
                       fontSize: '12px',
                       color: '#666'
                     }}>
                       <div style={{ textAlign: 'center', minWidth: '70px' }}>
                         <div style={{ fontWeight: 'bold', color: '#2d1810', fontSize: '14px' }}>{stats.count}</div>
                         <div>activities</div>
                       </div>
                       
                       <div style={{ textAlign: 'center', minWidth: '90px' }}>
                         <div style={{ fontWeight: 'bold', color: '#2d1810', fontSize: '14px' }}>{formatTime(stats.totalTime)}</div>
                         <div>total time</div>
                         {stats.count > 1 && (
                           <div style={{ color: '#888', fontSize: '11px' }}>({formatTime(avgTime)} avg)</div>
                         )}
                       </div>
                       
                       <div style={{ textAlign: 'center', minWidth: '90px' }}>
                         <div style={{ fontWeight: 'bold', color: '#2d1810', fontSize: '14px' }}>{formatDistance(stats.totalDistance)}</div>
                         <div>total distance</div>
                         {stats.count > 1 && (
                           <div style={{ color: '#888', fontSize: '11px' }}>({formatDistance(avgDistance)} avg)</div>
                         )}
                       </div>
                       
                       <div style={{ textAlign: 'center', minWidth: '90px' }}>
                         <div style={{ fontWeight: 'bold', color: '#2d1810', fontSize: '14px' }}>{formatDate(stats.lastDate)}</div>
                         <div>last activity</div>
                       </div>
                       
                       <Sparkline 
                         data={sparklineMode === 'cumulative' ? (cumulativeData[type] || []) : (weeklySparklineData[type] || [])} 
                         color={activityColors[type] || activityColors.default}
                         width={80}
                         height={30}
                         timeRange={timeRange}
                         mode={sparklineMode}
                       />
                     </div>
                   </div>
                 );
              })
            );
            
            return activitiesList;
          })()}
        </div>
      </div>

      <div className="heatmap-container">
      </div>

      {/* Tooltip */}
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
            whiteSpace: 'pre-line',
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

export default StravaHeatmapDashboard; 