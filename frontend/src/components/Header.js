import React from 'react';
import { useNavigate } from 'react-router-dom';
import './Header.css';

const Header = ({ 
  user, 
  onLogout, 
  pageName = "Music Analytics Hub",
  showHomeButton = true,
  className = "",
  theme = "default" // default, spotify, strava
}) => {
  const navigate = useNavigate();

  const handleHomeClick = () => {
    navigate('/home');
  };

  const getUserDisplayName = () => {
    return user?.display_name || user?.email?.split('@')[0] || 'User';
  };

  const getUserAvatar = () => {
    return user?.avatar_url || user?.images?.[0]?.url || null;
  };

  const getDefaultAvatar = () => {
    const name = getUserDisplayName();
    return `https://ui-avatars.com/api/?name=${encodeURIComponent(name)}&background=4a5568&color=fff`;
  };

  return (
    <div className={`header-container ${className} ${theme}-theme`}>
      <div className="container">
        <div className="header">
          <div className="header-left">
            {showHomeButton && (
              <button 
                className="home-button"
                onClick={handleHomeClick}
                aria-label="Go to home"
              >
                🏠
              </button>
            )}
            <div className="page-name">{pageName}</div>
          </div>
          
          <div className="header-right">
            <div className="user-info">
              <img 
                src={getUserAvatar() || getDefaultAvatar()} 
                alt="User Avatar" 
                className="user-avatar"
                onError={(e) => {
                  e.target.src = getDefaultAvatar();
                }}
              />
              <span className="username">{getUserDisplayName()}</span>
              <button onClick={onLogout} className="logout-button">
                Logout
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Header; 