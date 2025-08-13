import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import Header from './Header';
import './LandingPage.css';

const LandingPage = ({ user, onLogout }) => {
  const navigate = useNavigate();
  const [connections, setConnections] = useState({
    spotify: false,
    strava: false
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    checkConnections();
    
    // Set up periodic connection checking every 5 minutes
    const interval = setInterval(() => {
      console.log('🔄 Periodic connection check...');
      checkConnections();
    }, 5 * 60 * 1000); // 5 minutes
    
    // Cleanup interval on unmount
    return () => clearInterval(interval);
  }, []);

  const checkConnections = async () => {
    try {
      console.log('🔍 Checking service connections...');
      
      // Check if user has connected services - these endpoints now auto-refresh tokens
      const [spotifyCheck, stravaCheck] = await Promise.all([
        axios.get('/api/spotify-auth-status').catch((error) => {
          console.log('Spotify auth check failed:', error.response?.data?.error || error.message);
          return { data: { connected: false } };
        }),
        axios.get('/api/strava-auth-status').catch((error) => {
          console.log('Strava auth check failed:', error.response?.data?.error || error.message);
          return { data: { connected: false } };
        })
      ]);
      
      const newConnections = {
        spotify: spotifyCheck.data.connected,
        strava: stravaCheck.data.connected
      };
      
      console.log('🔗 Service connections:', newConnections);
      setConnections(newConnections);
    } catch (error) {
      console.error('Error checking connections:', error);
      // Set all to false if there's a general error
      setConnections({ spotify: false, strava: false });
    } finally {
      setLoading(false);
    }
  };

  const handleTileClick = (tileId) => {
    switch (tileId) {
      case 'spotify-dashboard':
        if (connections.spotify) {
          navigate('/spotify');
        } else {
          handleConnectService('spotify');
        }
        break;
      case 'strava-dashboard':
        if (connections.strava) {
          navigate('/strava');
        } else {
          handleConnectService('strava');
        }
        break;
      case 'ski-resort-dashboard':
        navigate('/ski-resorts');
        break;
      default:
        console.log('Feature not available yet');
    }
  };

  const handleConnectService = (service) => {
    // Use window.location to navigate directly to the connect endpoint
    // The browser will include cookies automatically
    window.location.href = `http://localhost:5000/api/connect/${service}`;
  };

  const tiles = [
    {
      id: 'spotify-dashboard',
      title: 'Spotify Analytics',
      subtitle: connections.spotify ? 'View your music insights' : 'Connect to get started',
      type: connections.spotify ? 'active-spotify' : 'connect-spotify',
      service: 'spotify'
    },
    {
      id: 'strava-dashboard',
      title: 'Strava Analytics',
      subtitle: connections.strava ? 'View your workout insights' : 'Connect to get started',
      type: connections.strava ? 'active-strava' : 'connect-strava',
      service: 'strava'
    },
    {
      id: 'ski-resort-dashboard',
      title: 'Ski Resort Conditions',
      subtitle: 'View real-time ski resort data',
      type: 'active-ski',
      service: 'ski'
    },
    ...Array(7).fill(null).map((_, index) => ({
      id: `disabled-${index}`,
      title: 'Coming Soon',
      subtitle: 'More features in development',
      type: 'disabled',
    }))
  ];

  if (loading) {
    return (
      <div className="landing-container">
        <div className="loading-state">
          <div className="spinner"></div>
          <p>Loading your dashboard...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="landing-container">
      <Header 
        user={user} 
        onLogout={onLogout} 
        pageName="Music Analytics Hub" 
        showHomeButton={false}
        theme="light"
      />

      <div className="landing-content">
        <div className="container">
          <div className="welcome-section">
            <h1 className="welcome-title">
              Welcome back, {user?.display_name?.split(' ')[0] || user?.email?.split('@')[0] || 'there'}!
            </h1>
            <p className="welcome-subtitle">
              Connect your accounts and explore your data analytics
            </p>
          </div>

          <div className="tiles-grid">
            {tiles.map((tile) => (
              <div
                key={tile.id}
                className={`tile tile-${tile.type}`}
                onClick={() => handleTileClick(tile.id)}
              >
                              <div className="tile-content">
                {tile.icon && <div className="tile-icon">{tile.icon}</div>}
                <h3 className="tile-title">{tile.title}</h3>
                <p className="tile-subtitle">{tile.subtitle}</p>
                {(tile.type === 'connect' || tile.type === 'connect-spotify' || tile.type === 'connect-strava') && (
                  <div className="connect-button">
                    <span>Connect {tile.service}</span>
                  </div>
                )}
              </div>
                              {(tile.type === 'active' || tile.type === 'active-spotify' || tile.type === 'active-strava') && (
                <div className="tile-indicator">
                  <div className="pulse-dot"></div>
                </div>
              )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

export default LandingPage; 