import React, { useState, useEffect } from 'react';
import Header from './Header';
import './SkiResortDashboard.css';

const SkiResortDashboard = ({ user, onLogout }) => {
  const [resorts, setResorts] = useState([]);
  const [selectedResort, setSelectedResort] = useState(null);
  const [resortDetails, setResortDetails] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [scraping, setScraping] = useState(false);

  // Fetch resorts summary on component mount
  useEffect(() => {
    fetchResorts();
  }, []);

  const fetchResorts = async () => {
    try {
      setLoading(true);
      const response = await fetch('/api/ski-resorts');
      const data = await response.json();
      
      if (data.success) {
        setResorts(data.resorts || []);
      } else {
        setError('Failed to load ski resort data');
      }
    } catch (err) {
      setError('Error connecting to server');
      console.error('Error fetching resorts:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchResortDetails = async (resortKey) => {
    try {
      setLoading(true);
      const response = await fetch(`/api/ski-resorts/${resortKey}`);
      const data = await response.json();
      
      if (data.success) {
        setResortDetails(data);
      } else {
        setError(`Failed to load details for ${resortKey}`);
      }
    } catch (err) {
      setError('Error fetching resort details');
      console.error('Error fetching resort details:', err);
    } finally {
      setLoading(false);
    }
  };

  const triggerScrape = async (resortKey = null) => {
    try {
      setScraping(true);
      const url = resortKey 
        ? `/api/ski-resorts/${resortKey}/scrape` 
        : '/api/ski-resorts/scrape';
      
      const response = await fetch(url, { method: 'POST' });
      const data = await response.json();
      
      if (data.success) {
        // Refresh data after successful scrape
        await fetchResorts();
        if (selectedResort) {
          await fetchResortDetails(selectedResort);
        }
      } else {
        setError(data.error || 'Scrape failed');
      }
    } catch (err) {
      setError('Error triggering scrape');
      console.error('Error triggering scrape:', err);
    } finally {
      setScraping(false);
    }
  };

  const handleResortSelect = (resortKey) => {
    setSelectedResort(resortKey);
    setResortDetails(null);
    fetchResortDetails(resortKey);
  };

  const getDifficultyColor = (difficulty) => {
    switch (difficulty?.toLowerCase()) {
      case 'beginner': return '#4CAF50';
      case 'intermediate': return '#2196F3';
      case 'advanced': return '#FF9800';
      case 'expert': return '#F44336';
      default: return '#9E9E9E';
    }
  };

  const getStatusIcon = (status) => {
    switch (status?.toLowerCase()) {
      case 'open': return '🟢';
      case 'closed': return '🔴';
      default: return '⚪';
    }
  };

  if (loading && !resorts.length) {
    return (
      <div className="ski-resort-dashboard">
        <div className="loading">
          <div className="loading-spinner"></div>
          <p>Loading ski resort data...</p>
        </div>
      </div>
    );
  }

  if (error && !resorts.length) {
    return (
      <div className="ski-resort-dashboard">
        <div className="error">
          <h3>⚠️ Error Loading Ski Data</h3>
          <p>{error}</p>
          <button onClick={fetchResorts} className="retry-button">
            Try Again
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="ski-resort-dashboard">
      <Header 
        user={user} 
        onLogout={onLogout} 
        pageName="Ski Resort Conditions"
        theme="ski"
      />

      <div className="container">
        <div className="dashboard-header">
          <h2>🎿 Ski Resort Conditions</h2>
          <div className="header-controls">
            <button 
              onClick={() => triggerScrape()} 
              disabled={scraping}
              className="scrape-button"
            >
              {scraping ? '🔄 Scraping...' : '🔄 Update All'}
            </button>
          </div>
        </div>

      {error && (
        <div className="error-banner">
          <span>⚠️ {error}</span>
          <button onClick={() => setError(null)}>✖</button>
        </div>
      )}

      <div className="dashboard-content">
        {/* Resorts Overview */}
        <div className="resorts-overview">
          <h3>Ski Resorts</h3>
          {resorts.length === 0 ? (
            <div className="no-data">
              <p>No ski resort data available</p>
              <button onClick={() => triggerScrape()} className="scrape-button">
                Scrape Data
              </button>
            </div>
          ) : (
            <div className="resorts-grid">
              {resorts.map((resort) => (
                <div 
                  key={resort.key} 
                  className={`resort-card ${selectedResort === resort.key ? 'selected' : ''}`}
                  onClick={() => handleResortSelect(resort.key)}
                >
                  <div className="resort-header">
                    <h4>{resort.name}</h4>
                    <span className="country">{resort.country}</span>
                  </div>
                  
                  <div className="resort-stats">
                    <div className="stat">
                      <span className="label">Runs:</span>
                      <span className="value">
                        {resort.open_runs}/{resort.total_runs}
                      </span>
                    </div>
                    <div className="stat">
                      <span className="label">Lifts:</span>
                      <span className="value">
                        {resort.open_lifts}/{resort.total_lifts}
                      </span>
                    </div>
                  </div>
                  
                  <div className="resort-footer">
                    <span className="last-updated">
                      {resort.last_updated 
                        ? `Updated: ${new Date(resort.last_updated).toLocaleDateString()}`
                        : 'Never updated'
                      }
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Resort Details */}
        {selectedResort && (
          <div className="resort-details">
            <div className="details-header">
              <h3>
                {resortDetails?.resort?.name || selectedResort} Details
              </h3>
              <button 
                onClick={() => triggerScrape(selectedResort)}
                disabled={scraping}
                className="scrape-button small"
              >
                {scraping ? '🔄' : '🔄 Update'}
              </button>
            </div>

            {loading ? (
              <div className="loading">
                <div className="loading-spinner small"></div>
                <p>Loading resort details...</p>
              </div>
            ) : resortDetails ? (
              <div className="details-content">
                {/* Resort Info */}
                <div className="resort-info">
                  <p><strong>Country:</strong> {resortDetails.resort.country}</p>
                  <p><strong>Website:</strong> 
                    <a 
                      href={resortDetails.resort.url} 
                      target="_blank" 
                      rel="noopener noreferrer"
                    >
                      {resortDetails.resort.url}
                    </a>
                  </p>
                </div>

                {/* Conditions */}
                {resortDetails.conditions && (
                  <div className="conditions-section">
                    <h4>❄️ Current Conditions</h4>
                    <div className="conditions-grid">
                      {resortDetails.conditions.temperature && (
                        <div className="condition-item">
                          <span className="label">Temperature:</span>
                          <span className="value">
                            {resortDetails.conditions.temperature}°C
                          </span>
                        </div>
                      )}
                      {resortDetails.conditions.weather_condition && (
                        <div className="condition-item">
                          <span className="label">Weather:</span>
                          <span className="value">
                            {resortDetails.conditions.weather_condition}
                          </span>
                        </div>
                      )}
                      {resortDetails.conditions.snow_depth && (
                        <div className="condition-item">
                          <span className="label">Snow Depth:</span>
                          <span className="value">
                            {resortDetails.conditions.snow_depth} cm
                          </span>
                        </div>
                      )}
                      {resortDetails.conditions.new_snow && (
                        <div className="condition-item">
                          <span className="label">New Snow:</span>
                          <span className="value">
                            {resortDetails.conditions.new_snow} cm
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Ski Runs */}
                {resortDetails.runs && resortDetails.runs.length > 0 && (
                  <div className="runs-section">
                    <h4>🎿 Ski Runs ({resortDetails.runs.length})</h4>
                    <div className="runs-list">
                      {resortDetails.runs.map((run, index) => (
                        <div key={index} className="run-item">
                          <span className="status">{getStatusIcon(run.status)}</span>
                          <span className="name">{run.name}</span>
                          <span 
                            className="difficulty"
                            style={{ color: getDifficultyColor(run.difficulty) }}
                          >
                            {run.difficulty}
                          </span>
                          {run.sector && (
                            <span className="sector">{run.sector}</span>
                          )}
                          {run.is_groomed && <span className="groomed">🎿</span>}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Ski Lifts */}
                {resortDetails.lifts && resortDetails.lifts.length > 0 && (
                  <div className="lifts-section">
                    <h4>🚡 Ski Lifts ({resortDetails.lifts.length})</h4>
                    <div className="lifts-list">
                      {resortDetails.lifts.map((lift, index) => (
                        <div key={index} className="lift-item">
                          <span className="status">{getStatusIcon(lift.status)}</span>
                          <span className="name">{lift.name}</span>
                          <span className="type">{lift.lift_type}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {(!resortDetails.runs || resortDetails.runs.length === 0) && 
                 (!resortDetails.lifts || resortDetails.lifts.length === 0) && (
                  <div className="no-data">
                    <p>No detailed data available for this resort</p>
                    <p>Try updating the data or check back later</p>
                  </div>
                )}
              </div>
            ) : (
              <div className="no-data">
                <p>Failed to load resort details</p>
              </div>
            )}
          </div>
        )}
      </div>
      </div>
    </div>
  );
};

export default SkiResortDashboard; 