import React, { useState } from 'react';
import axios from 'axios';
import './Login.css';

const Login = () => {
  const [isRegistering, setIsRegistering] = useState(false);
  const [formData, setFormData] = useState({
    email: '',
    password: '',
    displayName: ''
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleInputChange = (e) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value
    });
    setError(''); // Clear error when user types
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const endpoint = isRegistering ? '/api/register' : '/api/login';
      const payload = isRegistering 
        ? formData 
        : { email: formData.email, password: formData.password };

      const response = await axios.post(endpoint, payload);
      
      // Redirect to home page on success
      window.location.href = '/home';
    } catch (error) {
      setError(error.response?.data?.error || 'An error occurred');
    } finally {
      setLoading(false);
    }
  };

  const toggleMode = () => {
    setIsRegistering(!isRegistering);
    setFormData({ email: '', password: '', displayName: '' });
    setError('');
  };

  return (
    <div className="login-container">
      <div className="login-card">
        <div className="login-header">
          <h1 className="login-title">Music Analytics Hub</h1>
          <p className="login-subtitle">
            {isRegistering 
              ? 'Create your account to get started' 
              : 'Sign in to your account'
            }
          </p>
        </div>

        <form onSubmit={handleSubmit} className="login-form">
          <div className="form-group">
            <label htmlFor="email">Email</label>
            <input
              type="email"
              id="email"
              name="email"
              value={formData.email}
              onChange={handleInputChange}
              required
              placeholder="Enter your email"
            />
          </div>

          <div className="form-group">
            <label htmlFor="password">Password</label>
            <input
              type="password"
              id="password"
              name="password"
              value={formData.password}
              onChange={handleInputChange}
              required
              placeholder="Enter your password"
              minLength="6"
            />
          </div>

          {isRegistering && (
            <div className="form-group">
              <label htmlFor="displayName">Display Name (Optional)</label>
              <input
                type="text"
                id="displayName"
                name="displayName"
                value={formData.displayName}
                onChange={handleInputChange}
                placeholder="How should we call you?"
              />
            </div>
          )}

          {error && (
            <div className="error-message">
              {error}
            </div>
          )}

          <button 
            type="submit" 
            className="btn btn-primary"
            disabled={loading}
          >
            {loading ? 'Please wait...' : (isRegistering ? 'Create Account' : 'Sign In')}
          </button>
        </form>

        <div className="login-footer">
          <p>
            {isRegistering ? 'Already have an account?' : "Don't have an account?"}{' '}
            <button 
              type="button" 
              className="link-button"
              onClick={toggleMode}
            >
              {isRegistering ? 'Sign in' : 'Create one'}
            </button>
          </p>
        </div>

        <div className="info-section">
          <p>Once signed in, you can connect your:</p>
          <div className="service-list">
            <div className="service-item">
              <span className="service-icon">♪</span>
              <span>Spotify account for music analytics</span>
            </div>
            <div className="service-item">
              <span className="service-icon">🏃</span>
              <span>Strava account for workout insights</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Login; 