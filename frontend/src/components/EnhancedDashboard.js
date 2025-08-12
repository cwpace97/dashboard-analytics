import React, { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import Header from './Header';
import DatabaseTopTracks from './DatabaseTopTracks';
import DatabaseTopArtists from './DatabaseTopArtists';
import ListeningStats from './ListeningStats';
import HeatmapDashboard from './HeatmapDashboard';
import SpatialHeatmap from './SpatialHeatmap';
import MusicTicker from './MusicTicker';

const EnhancedDashboard = ({ user, onLogout }) => {
  const [dbTopTracks, setDbTopTracks] = useState([]);
  const [dbTopArtists, setDbTopArtists] = useState([]);
  const [listeningStats, setListeningStats] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [timeRange, setTimeRange] = useState('medium_term');
  const [lastRefresh, setLastRefresh] = useState(null);
  const refreshInterval = useRef(null);

      useEffect(() => {
      fetchDatabaseData();
      
      // Set up automatic refresh every 60 seconds to catch hourly collections
      refreshInterval.current = setInterval(() => {
        fetchDatabaseData(true); // Silent refresh
      }, 60000);

      return () => {
        if (refreshInterval.current) {
          clearInterval(refreshInterval.current);
        }
      };
    }, [timeRange]); // eslint-disable-line react-hooks/exhaustive-deps

  const fetchDatabaseData = async (silent = false) => {
    if (!silent) {
      setLoading(true);
      setError('');
    }
    
    try {
      const [tracksResponse, artistsResponse, statsResponse] = await Promise.all([
        axios.get(`/api/db-top-tracks?time_range=${timeRange}`),
        axios.get(`/api/db-top-artists?time_range=${timeRange}`),
        axios.get('/api/listening-stats')
      ]);

      const newTracks = tracksResponse.data.items || [];
      const newArtists = artistsResponse.data.items || [];
      const newStats = statsResponse.data || {};

      // Check if data has actually changed
      const dataChanged = (
        JSON.stringify(newTracks) !== JSON.stringify(dbTopTracks) ||
        JSON.stringify(newArtists) !== JSON.stringify(dbTopArtists) ||
        JSON.stringify(newStats) !== JSON.stringify(listeningStats)
      );

      if (dataChanged || !silent) {
        setDbTopTracks(newTracks);
        setDbTopArtists(newArtists);
        setListeningStats(newStats);
        setLastRefresh(new Date());
        
        if (silent && dataChanged) {
          console.log('📊 Analytics automatically refreshed - new data detected');
        }
      }
    } catch (error) {
      console.error('Error fetching database data:', error);
      if (!silent) {
        setError('Failed to load your personalized analytics. Data will be collected automatically!');
      }
    } finally {
      if (!silent) {
        setLoading(false);
      }
    }
  };

  const getTimeRangeLabel = (range) => {
    switch (range) {
      case 'short_term': return 'Last 4 Weeks';
      case 'medium_term': return 'Last 6 Months';
      case 'long_term': return 'All Time';
      default: return 'Last 6 Months';
    }
  };

  const getNextCollectionTime = () => {
    const now = new Date();
    const nextHour = now.getHours() + 1;
    if (nextHour === 24) {
      return 'next hour (12am)';
    } else if (nextHour === 12) {
      return 'next hour (12pm)';
    } else if (nextHour > 12) {
      return `next hour (${nextHour - 12}pm)`;
    } else {
      return `next hour (${nextHour}am)`;
    }
  };

  const formatLastRefresh = () => {
    if (!lastRefresh) return '';
    const now = new Date();
    const diffInSeconds = Math.floor((now - lastRefresh) / 1000);
    
    if (diffInSeconds < 60) return 'just now';
    if (diffInSeconds < 3600) return `${Math.floor(diffInSeconds / 60)}m ago`;
    return `${Math.floor(diffInSeconds / 3600)}h ago`;
  };

  return (
    <div className="dashboard-container">
      <Header 
        user={user} 
        onLogout={onLogout} 
        pageName="🎵 Music Analytics" 
        showHomeButton={true}
        theme="spotify"
      />

      <div className="container">
        <div className="welcome-section">
          <h1 className="welcome-title">Your Personal Music Analytics</h1>
          <p className="welcome-subtitle">
            Real play counts and comprehensive insights from your listening database
          </p>
          
          {/* Auto-collection info */}
          <div style={{ 
            background: 'rgba(29, 185, 84, 0.1)',
            border: '1px solid rgba(29, 185, 84, 0.3)',
            borderRadius: '10px',
            padding: '15px',
            margin: '20px 0',
            textAlign: 'center'
          }}>
            <h4 style={{ color: '#1db954', margin: '0 0 8px 0' }}>Automatic Data Collection</h4>
            <p style={{ color: '#b3b3b3', margin: '0', fontSize: '14px' }}>
              Your listening data is automatically collected 
              <strong style={{ color: '#1ed760' }}> every hour</strong> from Spotify
            </p>
            <p style={{ color: '#888', margin: '5px 0 0 0', fontSize: '12px' }}>
              Next collection: {getNextCollectionTime()} • Analytics refresh automatically
              {lastRefresh && ` • Last updated: ${formatLastRefresh()}`}
            </p>
          </div>
          
          <div style={{ 
            display: 'flex', 
            gap: '15px', 
            justifyContent: 'center',
            marginTop: '20px',
            flexWrap: 'wrap'
          }}>
          </div>
        </div>

        {error && <div className="error">{error}</div>}

        {/* Listening Stats Overview */}
        <ListeningStats stats={listeningStats} />

        {/* Heatmap Section */}
        <HeatmapDashboard />

        {/* Spatial Heatmap Section */}
        <SpatialHeatmap timeRange={timeRange} />

        <div className="time-filter">
          <button
            className={timeRange === 'short_term' ? 'active' : ''}
            onClick={() => setTimeRange('short_term')}
          >
            Last 4 Weeks
          </button>
          <button
            className={timeRange === 'medium_term' ? 'active' : ''}
            onClick={() => setTimeRange('medium_term')}
          >
            Last 6 Months
          </button>
          <button
            className={timeRange === 'long_term' ? 'active' : ''}
            onClick={() => setTimeRange('long_term')}
          >
            All Time
          </button>
        </div>

        {loading ? (
          <div className="loading">
            <h3>Loading your personalized analytics...</h3>
          </div>
        ) : (
          <div className="dashboard-grid">
            <DatabaseTopTracks tracks={dbTopTracks} timeRange={getTimeRangeLabel(timeRange)} />
            <DatabaseTopArtists artists={dbTopArtists} timeRange={getTimeRangeLabel(timeRange)} />
          </div>
        )}

        {!loading && dbTopTracks.length === 0 && (
          <div style={{ 
            textAlign: 'center', 
            padding: '40px',
            background: 'rgba(255, 255, 255, 0.05)',
            borderRadius: '15px',
            margin: '20px 0'
          }}>
            <h3 style={{ color: '#1db954', marginBottom: '15px' }}>🚀 Getting Started</h3>
            <p style={{ color: '#b3b3b3', marginBottom: '20px' }}>
              Your personal analytics will grow automatically! Here's how it works:
            </p>
            <ol style={{ 
              textAlign: 'left', 
              maxWidth: '500px', 
              margin: '0 auto',
              color: '#b3b3b3',
              lineHeight: '1.6'
            }}>
              <li>🎵 Play music on Spotify throughout your day</li>
              <li>⏰ Data is collected automatically every hour</li>
              <li>📈 Your analytics grow over time with real play counts</li>
              <li>🔄 Dashboard refreshes automatically when new data arrives</li>
            </ol>

          </div>
        )}

        {/* Music Ticker at bottom */}
        <MusicTicker />
      </div>
    </div>
  );
};

export default EnhancedDashboard; 