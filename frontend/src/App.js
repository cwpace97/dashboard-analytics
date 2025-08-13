import React, { useState, useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import axios from 'axios';
import Login from './components/Login';
import LandingPage from './components/LandingPage';
import EnhancedDashboard from './components/EnhancedDashboard';
import StravaDashboard from './components/StravaDashboard';
import SkiResortDashboard from './components/SkiResortDashboard';
import './App.css';

// Configure axios to include credentials
axios.defaults.withCredentials = true;

function App() {
  const [user, setUser] = useState(null);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    checkAuthStatus();
  }, []);

  const checkAuthStatus = async () => {
    try {
      console.log('🔍 Checking authentication status...');
      const response = await axios.get('/api/auth-status');
      if (response.data.authenticated) {
        console.log('✅ User is authenticated, fetching profile...');
        const userResponse = await axios.get('/api/me');
        setUser(userResponse.data);
        setIsAuthenticated(true);
        console.log('👤 User profile loaded:', userResponse.data.display_name || userResponse.data.email);
      } else {
        console.log('❌ User is not authenticated');
        setIsAuthenticated(false);
        setUser(null);
      }
    } catch (error) {
      console.log('❌ Authentication check failed:', error.response?.data?.error || error.message);
      setIsAuthenticated(false);
      setUser(null);
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = async () => {
    try {
      await axios.post('/api/logout');
      setUser(null);
      setIsAuthenticated(false);
    } catch (error) {
      console.error('Logout error:', error);
    }
  };

  if (loading) {
    return (
      <div className="container">
        <div className="loading">
          <h2>Loading...</h2>
        </div>
      </div>
    );
  }

  return (
    <Router>
      <div className="App">
        <Routes>
          <Route 
            path="/login" 
            element={
              isAuthenticated ? 
                <Navigate to="/home" replace /> : 
                <Login />
            } 
          />
          <Route 
            path="/home" 
            element={
              isAuthenticated ? 
                <LandingPage user={user} onLogout={handleLogout} /> : 
                <Navigate to="/login" replace />
            } 
          />
          <Route 
            path="/spotify" 
            element={
              isAuthenticated ? 
                <EnhancedDashboard user={user} onLogout={handleLogout} /> : 
                <Navigate to="/login" replace />
            } 
          />
          <Route 
            path="/strava" 
            element={
              isAuthenticated ? 
                <StravaDashboard user={user} onLogout={handleLogout} /> : 
                <Navigate to="/login" replace />
            } 
          />
          <Route 
            path="/ski-resorts" 
            element={
              isAuthenticated ? 
                <SkiResortDashboard user={user} onLogout={handleLogout} /> : 
                <Navigate to="/login" replace />
            } 
          />
          <Route 
            path="/" 
            element={
              <Navigate to={isAuthenticated ? "/home" : "/login"} replace />
            } 
          />
        </Routes>
      </div>
    </Router>
  );
}

export default App; 