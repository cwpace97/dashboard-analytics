import React, { useState, useEffect } from 'react';
import axios from 'axios';

const MusicTicker = () => {
  const [recentlyPlayed, setRecentlyPlayed] = useState([]);

  useEffect(() => {
    // Fetch data immediately
    fetchRecentlyPlayed();

    // Set up interval for data fetching every 5 minutes (cached on backend)
    const recentlyPlayedInterval = setInterval(fetchRecentlyPlayed, 5 * 60000);

    return () => {
      clearInterval(recentlyPlayedInterval);
    };
  }, []);

  const fetchRecentlyPlayed = async () => {
    try {
      const response = await axios.get('/api/recently-played');
      const tracks = response.data.items || [];
      setRecentlyPlayed(tracks);
      console.log(`🎵 Ticker: Loaded ${tracks.length} recently played tracks`);
    } catch (error) {
      console.error('Error fetching recently played:', error);
    }
  };

  const formatDuration = (ms) => {
    const minutes = Math.floor(ms / 60000);
    const seconds = Math.floor((ms % 60000) / 1000);
    return `${minutes}:${seconds.toString().padStart(2, '0')}`;
  };

  const formatTimeAgo = (dateString) => {
    const date = new Date(dateString);
    const now = new Date();
    const diffInMinutes = Math.floor((now - date) / (1000 * 60));
    
    if (diffInMinutes < 1) return 'just now';
    if (diffInMinutes < 60) return `${diffInMinutes}m ago`;
    const diffInHours = Math.floor(diffInMinutes / 60);
    if (diffInHours < 24) return `${diffInHours}h ago`;
    return `${Math.floor(diffInHours / 24)}d ago`;
  };

  // Get the 10 most recent tracks for ticker display
  const tickerTracks = recentlyPlayed.slice(0, 10);
  
  // Calculate animation duration and distance - set your desired time here!
  const desiredDurationSeconds = 45; // Slower since we have more space
  const trackWidth = 320; // Increased width for full-width ticker  
  const totalTrackWidth = tickerTracks.length * trackWidth;
  const animationDuration = desiredDurationSeconds;
  
  // Debug info (remove in production)
  React.useEffect(() => {
    if (tickerTracks.length > 0) {
      console.log(`🎵 Ticker: ${tickerTracks.length} tracks × ${trackWidth}px = ${totalTrackWidth}px total`);
      console.log(`🎵 Ticker: Moving ${totalTrackWidth}px in ${animationDuration}s = ${Math.round(totalTrackWidth/animationDuration)}px/s`);
    }
  }, [tickerTracks.length, animationDuration, trackWidth, totalTrackWidth]);
  
  const TickerTrack = ({ track, index }) => (
    <div style={{
      display: 'flex',
      alignItems: 'center',
      gap: '15px',
      width: '300px', // Increased width for full-width display
      paddingRight: '20px',
      flexShrink: 0,
      overflow: 'hidden'
    }}>
      <img
        src={track.track.album.images[2]?.url || track.track.album.images[0]?.url}
        alt={track.track.album.name}
        style={{
          width: '45px',
          height: '45px',
          borderRadius: '8px',
          objectFit: 'cover',
          flexShrink: 0
        }}
      />
      <div style={{ 
        flex: 1, 
        minWidth: 0,
        width: '220px', // Increased text area width
        overflow: 'hidden'
      }}>
        <div style={{
          display: 'flex',
          alignItems: 'center',
          gap: '10px',
          marginBottom: '2px'
        }}>
          <span style={{
            color: '#1db954',
            fontSize: '10px',
            fontWeight: '600',
            textTransform: 'uppercase',
            letterSpacing: '0.5px'
          }}>
            #{index + 1}
          </span>
          <span style={{
            color: '#666',
            fontSize: '10px'
          }}>
            {formatTimeAgo(track.played_at)}
          </span>
        </div>
        <div style={{
          color: '#fff',
          fontSize: '14px',
          fontWeight: '500',
          marginBottom: '1px',
          whiteSpace: 'nowrap',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          lineHeight: '1.2',
          maxWidth: '220px'
        }}>
          {track.track.name}
        </div>
        <div style={{
          color: '#b3b3b3',
          fontSize: '11px',
          whiteSpace: 'nowrap',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          lineHeight: '1.1',
          maxWidth: '220px'
        }}>
          by {track.track.artists.map(a => a.name).join(', ')} • {formatDuration(track.track.duration_ms)}
        </div>
      </div>
    </div>
  );

  return (
    <div style={{
      position: 'fixed',
      bottom: 0,
      left: 0,
      right: 0,
      height: '80px',
      background: 'linear-gradient(90deg, rgba(25, 20, 20, 0.95) 0%, rgba(29, 185, 84, 0.1) 100%)',
      backdropFilter: 'blur(10px)',
      borderTop: '1px solid rgba(255, 255, 255, 0.1)',
      display: 'flex',
      alignItems: 'center',
      padding: '0 20px',
      zIndex: 1000,
      boxShadow: '0 -4px 20px rgba(0, 0, 0, 0.3)'
    }}>
      {/* Full-width Recently Played Ticker */}
      <div style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        overflow: 'hidden',
        position: 'relative'
      }}>
        {tickerTracks.length > 0 ? (
          <div className="ticker-container" style={{ width: '100%', height: '100%', position: 'relative' }}>
            {/* Ticker Label */}
            <div style={{
              position: 'absolute',
              top: '4px',
              left: '0px',
              color: '#1db954',
              fontSize: '10px',
              fontWeight: '600',
              textTransform: 'uppercase',
              letterSpacing: '0.5px',
              zIndex: 10
            }}>
              RECENTLY PLAYED • LIVE TICKER • FULL WIDTH
            </div>
            
            {/* Scrolling Container */}
            <div 
              className="ticker-scroll"
              style={{
                display: 'flex',
                alignItems: 'center',
                animation: `tickerScroll ${animationDuration}s linear infinite`,
                gap: '0px',
                willChange: 'transform',
                height: '100%',
                paddingTop: '15px',
                '--scroll-distance': `-${totalTrackWidth}px`
              }}
            >
              {/* First set of tracks */}
              {tickerTracks.map((track, index) => (
                <TickerTrack key={`first-${track.played_at}-${index}`} track={track} index={index} />
              ))}
              {/* Duplicate set for seamless loop */}
              {tickerTracks.map((track, index) => (
                <TickerTrack key={`second-${track.played_at}-${index}`} track={track} index={index} />
              ))}
            </div>
          </div>
        ) : (
          <div style={{
            color: '#666',
            fontSize: '14px',
            textAlign: 'center',
            width: '100%'
          }}>
            <span style={{ marginRight: '8px' }}>🎵</span>
            Your recently played tracks will appear here (data collected every hour)
          </div>
        )}
      </div>
    </div>
  );
};

export default MusicTicker; 