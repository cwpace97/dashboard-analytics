import React from 'react';

const DatabaseTopArtists = ({ artists, timeRange }) => {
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
      <h2>🎤 Top Artists (Database)</h2>
      <p style={{ color: '#b3b3b3', marginBottom: '20px' }}>
        Your most played artists with actual play counts - {timeRange}
      </p>
      
      {artists.length === 0 ? (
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
          {artists.slice(0, 10).map((artist, index) => (
            <div key={artist.artist_name} className="artist-item">
              <div style={{ 
                fontSize: '18px', 
                fontWeight: 'bold', 
                color: '#1db954', 
                width: '30px',
                textAlign: 'center'
              }}>
                {index + 1}
              </div>
              <div style={{
                width: '60px',
                height: '60px',
                borderRadius: '50%',
                background: 'linear-gradient(45deg, #1db954, #1ed760)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '24px',
                color: 'white'
              }}>
                🎤
              </div>
              <div className="artist-info">
                <h4 className="artist-name">{artist.artist_name}</h4>
                <p className="artist-genres">
                  {artist.unique_tracks} unique tracks
                </p>
                <p style={{ fontSize: '12px', color: '#888', margin: '2px 0 0 0' }}>
                  Last played: {formatLastPlayed(artist.last_played)}
                </p>
                <p style={{ fontSize: '11px', color: '#1db954', margin: '2px 0 0 0', fontWeight: '600' }}>
                  🔢 {formatPlayCount(artist.total_plays)} • {artist.unique_tracks} different songs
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
                  {artist.total_plays}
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

export default DatabaseTopArtists; 