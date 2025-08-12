import React from 'react';

const DatabaseTopTracks = ({ tracks, timeRange }) => {
  const formatDuration = (ms) => {
    const minutes = Math.floor(ms / 60000);
    const seconds = Math.floor((ms % 60000) / 1000);
    return `${minutes}:${seconds.toString().padStart(2, '0')}`;
  };

  const formatPlayCount = (count) => {
    if (count === 1) return '1 play';
    return `${count} plays`;
  };

  const formatLastPlayed = (dateString) => {
    const date = new Date(dateString);
    const now = new Date();
    const diffInDays = Math.floor((now - date) / (1000 * 60 * 60 * 24));
    
    if (diffInDays === 0) return 'Today';
    if (diffInDays === 1) return 'Yesterday';
    if (diffInDays < 7) return `${diffInDays} days ago`;
    if (diffInDays < 30) return `${Math.floor(diffInDays / 7)} weeks ago`;
    return `${Math.floor(diffInDays / 30)} months ago`;
  };

  return (
    <div className="card">
      <h2>🔥 Top Tracks (Database)</h2>
      <p style={{ color: '#b3b3b3', marginBottom: '20px' }}>
        Your most played songs with actual play counts - {timeRange}
      </p>
      
      {tracks.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '40px' }}>
          <p style={{ color: '#b3b3b3', marginBottom: '15px' }}>
            No listening history data yet!
          </p>
          <p style={{ color: '#888', fontSize: '14px' }}>
            Start playing music and check back later to see your personal analytics.
          </p>
        </div>
      ) : (
        <div>
          {tracks.slice(0, 10).map((track, index) => (
            <div key={track.track_id} className="track-item">
              <div style={{ 
                fontSize: '18px', 
                fontWeight: 'bold', 
                color: '#1db954', 
                width: '30px',
                textAlign: 'center'
              }}>
                {index + 1}
              </div>
              <img
                src={track.album_image_url || 'https://via.placeholder.com/60x60/1db954/ffffff?text=♪'}
                alt={track.album_name}
                className="track-image"
              />
              <div className="track-info">
                <h4 className="track-name">{track.track_name}</h4>
                <p className="track-artist">
                  by {track.artist_name}
                </p>
                <p style={{ fontSize: '12px', color: '#888', margin: '2px 0 0 0' }}>
                  {track.album_name} • {formatDuration(track.track_duration_ms)}
                </p>
                <p style={{ fontSize: '11px', color: '#1db954', margin: '2px 0 0 0', fontWeight: '600' }}>
                  🔢 {formatPlayCount(track.play_count)} • Last: {formatLastPlayed(track.last_played)}
                </p>
              </div>
              <div style={{ 
                fontSize: '24px', 
                color: '#1db954',
                display: 'flex',
                alignItems: 'center',
                flexDirection: 'column',
                textAlign: 'center',
                minWidth: '60px'
              }}>
                <div style={{ fontSize: '20px', fontWeight: 'bold' }}>
                  {track.play_count}
                </div>
                <div style={{ fontSize: '10px', color: '#888' }}>
                  plays  
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default DatabaseTopTracks; 