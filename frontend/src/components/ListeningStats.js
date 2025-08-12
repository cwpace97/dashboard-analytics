import React from 'react';

const ListeningStats = ({ stats }) => {
  if (!stats || Object.keys(stats).length === 0) {
    return (
      <div className="card">
        <h2>Your Listening Stats</h2>
        <p style={{ color: '#b3b3b3', textAlign: 'center', padding: '20px' }}>
          No listening statistics available yet. Start playing music to see your stats!
        </p>
      </div>
    );
  }

  const formatDate = (dateString) => {
    if (!dateString) return 'N/A';
    return new Date(dateString).toLocaleDateString();
  };

  const statItems = [
    {
      label: 'Total Plays',
      value: stats.total_plays?.toLocaleString() || '0',
      icon: '🎵',
      color: '#1db954'
    },
    {
      label: 'Unique Tracks',
      value: stats.unique_tracks?.toLocaleString() || '0',
      icon: '🎧',
      color: '#1ed760'
    },
    {
      label: 'Unique Artists',
      value: stats.unique_artists?.toLocaleString() || '0',
      icon: '🎤',
      color: '#ff6b6b'
    },
    {
      label: 'Total Listening Time',
      value: stats.formatted_listening_time || '0h 0m',
      icon: '⏱️',
      color: '#4ecdc4'
    }
  ];

  return (
    <div className="card">
      <h2>Your Listening Stats</h2>
      <p style={{ color: '#b3b3b3', marginBottom: '30px' }}>
        Comprehensive analytics from your personal listening database
      </p>
      
      <div style={{ 
        display: 'grid', 
        gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
        gap: '20px',
        marginBottom: '30px'
      }}>
        {statItems.map((item, index) => (
          <div key={index} style={{
            background: 'rgba(255, 255, 255, 0.05)',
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
          background: 'rgba(255, 255, 255, 0.03)',
          borderRadius: '10px',
          padding: '15px',
          marginTop: '20px'
        }}>
          <h4 style={{ margin: '0 0 10px 0', color: '#1db954' }}>📅 Activity Period</h4>
          <div style={{ 
            display: 'flex', 
            justifyContent: 'space-between',
            fontSize: '14px',
            color: '#b3b3b3'
          }}>
            <span>First tracked: {formatDate(stats.first_activity)}</span>
            <span>Last activity: {formatDate(stats.last_activity)}</span>
          </div>
        </div>
      )}
    </div>
  );
};

export default ListeningStats; 