import React from 'react';

const StravaWorkoutStats = ({ stats }) => {
  if (!stats || Object.keys(stats).length === 0) {
    return (
      <div className="card">
        <h2>Your Workout Stats</h2>
        <p style={{ color: '#b3b3b3', textAlign: 'center', padding: '20px' }}>
          No workout statistics available yet. Connect Strava to see your stats!
        </p>
      </div>
    );
  }

  const formatDistance = (meters) => {
    if (!meters) return '0 mi';
    const miles = (meters * 0.000621371).toFixed(1);
    return `${miles} mi`;
  };

  const formatTime = (seconds) => {
    if (!seconds) return '0h 0m';
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    return `${hours}h ${minutes}m`;
  };

  const statItems = [
    {
      label: 'Total Activities',
      value: stats.total_activities?.toLocaleString() || '0',
      icon: '🏃‍♂️',
      color: '#fc4c02'
    },
    {
      label: 'Total Distance',
      value: formatDistance(stats.total_distance),
      icon: '📏',
      color: '#ff6b35'
    },
    {
      label: 'Total Time',
      value: formatTime(stats.total_time),
      icon: '⏱️',
      color: '#4ecdc4'
    },
    {
      label: 'Avg Distance',
      value: formatDistance(stats.avg_distance),
      icon: '📊',
      color: '#45b7d1'
    }
  ];

  return (
    <div className="card">
      <h2>Your Workout Stats</h2>
      <p style={{ color: '#b3b3b3', marginBottom: '30px' }}>
        Comprehensive analytics from your Strava activities
      </p>
      
      <div style={{ 
        display: 'grid', 
        gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
        gap: '20px',
        marginBottom: '30px'
      }}>
        {statItems.map((item, index) => (
          <div key={index} style={{
            background: 'rgba(255, 255, 255, 0.4)',
            borderRadius: '15px',
            padding: '20px',
            textAlign: 'center',
            border: `2px solid ${item.color}20`,
            transition: 'all 0.3s ease'
          }}>
            <div style={{ fontSize: '32px', marginBottom: '10px' }}>
              {item.icon}
            </div>
            <div style={{ 
              fontSize: '24px', 
              fontWeight: 'bold', 
              color: item.color,
              marginBottom: '5px'
            }}>
              {item.value}
            </div>
            <div style={{ color: '#b3b3b3', fontSize: '14px' }}>
              {item.label}
            </div>
          </div>
        ))}
      </div>

      {(stats.first_activity || stats.last_activity) && (
        <div style={{ 
          background: 'rgba(128, 128, 128, 0.1)',
          borderRadius: '10px',
          padding: '15px',
          marginTop: '20px'
        }}>
          <h4 style={{ margin: '0 0 10px 0', color: '#fc4c02' }}>📅 Activity Period</h4>
          <div style={{ 
            display: 'flex', 
            justifyContent: 'space-between',
            fontSize: '14px',
            color: '#b3b3b3'
          }}>
            <span>First activity: {stats.first_activity}</span>
            <span>Last activity: {stats.last_activity}</span>
          </div>
        </div>
      )}
    </div>
  );
};

export default StravaWorkoutStats; 