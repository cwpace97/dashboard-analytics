import React, { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import Header from './Header';
import StravaWorkoutStats from './StravaWorkoutStats';
import StravaHeatmapDashboard from './StravaHeatmapDashboard';

const StravaDashboard = ({ user, onLogout }) => {
  const [workoutStats, setWorkoutStats] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [timeRange, setTimeRange] = useState('medium_term');
  const [lastRefresh, setLastRefresh] = useState(null);
  const [isStravaConnected, setIsStravaConnected] = useState(false);
  const refreshInterval = useRef(null);

  useEffect(() => {
    fetchStravaData();
    
    // Set up automatic refresh every 60 seconds
    refreshInterval.current = setInterval(() => {
      fetchStravaData(true); // Silent refresh
    }, 60000);

    return () => {
      if (refreshInterval.current) {
        clearInterval(refreshInterval.current);
      }
    };
  }, [timeRange]);

  const fetchStravaData = async (silent = false) => {
    if (!silent) {
      setLoading(true);
      setError('');
    }
    
    try {
      // First check if Strava is connected
      const authResponse = await axios.get('/api/strava-auth-status');
      setIsStravaConnected(authResponse.data.connected);
      
      if (!authResponse.data.connected) {
        if (!silent) {
          setLoading(false);
        }
        return;
      }

      const statsResponse = await axios.get(`/api/strava-stats?time_range=${timeRange}`);
      const newStats = statsResponse.data || {};

      // Check if data has actually changed
      const dataChanged = JSON.stringify(newStats) !== JSON.stringify(workoutStats);

      if (dataChanged || !silent) {
        setWorkoutStats(newStats);
        setLastRefresh(new Date());
        
        if (silent && dataChanged) {
          console.log('🏃‍♂️ Strava analytics automatically refreshed - new data detected');
        }
      }
    } catch (error) {
      console.error('Error fetching Strava data:', error);
      if (error.response?.status === 401 || error.response?.status === 403) {
        // Not authenticated with Strava
        setIsStravaConnected(false);
      } else if (!silent) {
        setError('Failed to load your workout analytics. Please ensure Strava is connected!');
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
      case 'long_term': return 'Last Year';
      case 'all_time': return 'All Time';
      default: return 'Last 6 Months';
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

  const handleManualCollection = async () => {
    setLoading(true);
    setError('');
    
    try {
      const response = await axios.post('/api/collect-strava-data');
      console.log('Manual collection result:', response.data);
      
      // Refresh the data after collection
      await fetchStravaData(false);
      
      // Show success message briefly
      setError(`✅ ${response.data.message}`);
      setTimeout(() => setError(''), 3000);
    } catch (error) {
      console.error('Error during manual collection:', error);
      setError('Failed to collect Strava data. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="dashboard-container strava-theme">
      <Header 
        user={user} 
        onLogout={onLogout} 
        pageName="🏃‍♂️ Strava Analytics" 
        showHomeButton={true}
        theme="strava"
      />

      <div className="container">
        <div className="welcome-section">
          <h1 className="welcome-title">Your Personal Workout Analytics</h1>
          <p className="welcome-subtitle">
            Comprehensive insights from your Strava activities and training data
          </p>
          
          {/* Strava connection info */}
          <div style={{ 
            background: 'rgba(252, 76, 2, 0.1)',
            border: '1px solid rgba(252, 76, 2, 0.3)',
            borderRadius: '10px',
            padding: '15px',
            margin: '20px 0',
            textAlign: 'center'
          }}>
            <h4 style={{ color: '#fc4c02', margin: '0 0 8px 0' }}>Strava Integration</h4>
            <p style={{ color: '#b3b3b3', margin: '0', fontSize: '14px' }}>
              Your workout data is synchronized from 
              <strong style={{ color: '#ff6b35' }}> Strava</strong>
            </p>
            <p style={{ color: '#888', margin: '5px 0 0 0', fontSize: '12px' }}>
              Analytics refresh automatically
              {lastRefresh && ` • Last updated: ${formatLastRefresh()}`}
            </p>
            {/* Only show load button if connected to Strava but have 0 activities */}
            {isStravaConnected && (!workoutStats.total_activities || workoutStats.total_activities === 0) && (
              <button 
                onClick={handleManualCollection}
                disabled={loading}
                style={{
                  marginTop: '10px',
                  padding: '8px 16px',
                  backgroundColor: loading ? '#666' : '#fc4c02',
                  color: 'white',
                  border: 'none',
                  borderRadius: '6px',
                  fontSize: '12px',
                  cursor: loading ? 'not-allowed' : 'pointer',
                  opacity: loading ? 0.6 : 1
                }}
              >
                {loading ? '🔄 Collecting All Activities...' : '📚 Load All Historical Data'}
              </button>
            )}
          </div>
        </div>

        {error && <div className="error">{error}</div>}

        {!isStravaConnected ? (
          // Show only the connect Strava section if not authenticated
          <div style={{ 
            textAlign: 'center', 
            padding: '40px',
            background: 'rgba(255, 255, 255, 0.05)',
            borderRadius: '15px',
            margin: '20px 0'
          }}>
            <h3 style={{ color: '#fc4c02', marginBottom: '15px' }}>🚀 Connect Your Strava</h3>
            <p style={{ color: '#b3b3b3', marginBottom: '20px' }}>
              Connect your Strava account to see your workout analytics! Here's what you'll get:
            </p>
            <ol style={{ 
              textAlign: 'left', 
              maxWidth: '500px', 
              margin: '0 auto',
              color: '#b3b3b3',
              lineHeight: '1.6'
            }}>
              <li>🏃‍♂️ Total activities, distance, and time tracking</li>
              <li>📊 Beautiful activity heatmaps with color-coded activity types</li>
              <li>📈 Historical trends and patterns in your training</li>
              <li>🔄 Automatic synchronization with your Strava data</li>
            </ol>
            <button 
              style={{
                marginTop: '20px',
                padding: '12px 24px',
                backgroundColor: '#fc4c02',
                color: 'white',
                border: 'none',
                borderRadius: '8px',
                fontSize: '16px',
                cursor: 'pointer'
              }}
              onClick={() => window.location.href = 'http://localhost:5000/api/strava/auth'}
            >
              Connect Strava Account
            </button>
          </div>
        ) : (
          // Show full dashboard if Strava is connected
          <>
            {/* Time Filter Buttons */}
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
                Last Year
              </button>
              <button
                className={timeRange === 'all_time' ? 'active' : ''}
                onClick={() => setTimeRange('all_time')}
              >
                All Time
              </button>
            </div>

            {/* Workout Stats Overview */}
            <StravaWorkoutStats stats={workoutStats} />

            {/* Heatmap Section */}
            <StravaHeatmapDashboard timeRange={timeRange} />

            {loading && (
              <div className="loading">
                <h3>Loading your workout analytics...</h3>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};

export default StravaDashboard; 