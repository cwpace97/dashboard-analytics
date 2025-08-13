const express = require('express');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const querystring = require('querystring');
const axios = require('axios');
const cron = require('node-cron');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const session = require('express-session');
const database = require('./database');
require('dotenv').config();

// Store active user sessions for cron jobs
const activeSessions = new Map(); // userId -> { access_token, refresh_token, last_activity }

const app = express();
const PORT = process.env.PORT || 5000;

// Configuration
const CLIENT_ID = process.env.SPOTIFY_CLIENT_ID;
const CLIENT_SECRET = process.env.SPOTIFY_CLIENT_SECRET;
const REDIRECT_URI = process.env.REDIRECT_URI || 'http://localhost:5000/callback';

// Strava API configuration
const STRAVA_CLIENT_ID = process.env.STRAVA_CLIENT_ID;
const STRAVA_CLIENT_SECRET = process.env.STRAVA_CLIENT_SECRET;
const STRAVA_REDIRECT_URI = process.env.STRAVA_REDIRECT_URI || 'http://localhost:5000/strava/callback';

// JWT and session configuration
const JWT_SECRET = process.env.JWT_SECRET || 'your-super-secret-jwt-key-change-in-production';
const SESSION_SECRET = process.env.SESSION_SECRET || 'your-super-secret-session-key-change-in-production';

// Authentication middleware
const authenticateToken = (req, res, next) => {
  const token = req.cookies.auth_token || req.headers.authorization?.split(' ')[1];
  
  if (!token) {
    return res.status(401).json({ error: 'No token provided' });
  }
  
  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) {
      return res.status(403).json({ error: 'Invalid token' });
    }
    req.user = user;
    next();
  });
};

// Middleware
app.use(cors({
  origin: process.env.FRONTEND_URI || 'http://localhost:3000',
  credentials: true
}));
app.use(cookieParser());
app.use(express.json());
app.use(session({
  secret: SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: {
    secure: process.env.NODE_ENV === 'production',
    httpOnly: true,
    maxAge: 24 * 60 * 60 * 1000 // 24 hours
  }
}));

// Generate a random string for state parameter (security)
const generateRandomString = (length) => {
  const characters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let result = '';
  for (let i = 0; i < length; i++) {
    result += characters.charAt(Math.floor(Math.random() * characters.length));
  }
  return result;
};

// Routes

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'Server is running!' });
});

// OAUTH INTEGRATION ROUTES

// Connect Spotify to user account
app.get('/api/connect/spotify', authenticateToken, (req, res) => {
  const state = generateRandomString(16);
  const scope = 'user-read-private user-read-email user-read-recently-played user-read-playback-state user-read-currently-playing user-top-read';
  
  // Store state with user ID for validation
  res.cookie('spotify_auth_state', JSON.stringify({ state, userId: req.user.userId }));
  
  const queryParams = querystring.stringify({
    response_type: 'code',
    client_id: CLIENT_ID,
    scope: scope,
    redirect_uri: REDIRECT_URI,
    state: state
  });
  
  res.redirect(`https://accounts.spotify.com/authorize?${queryParams}`);
});

// Legacy login route (for backward compatibility)
app.get('/login', (req, res) => {
  // Redirect to the new auth flow
  res.redirect(`${process.env.FRONTEND_URI}/login`);
});

// Spotify OAuth callback - handles Spotify's response
app.get('/callback', async (req, res) => {
  const code = req.query.code || null;
  const state = req.query.state || null;
  const storedStateData = req.cookies ? req.cookies['spotify_auth_state'] : null;
  
  let parsedStateData;
  try {
    parsedStateData = JSON.parse(storedStateData);
  } catch (error) {
    // Handle legacy state format
    if (storedStateData && typeof storedStateData === 'string') {
      parsedStateData = { state: storedStateData, userId: null };
    } else {
      res.redirect(`${process.env.FRONTEND_URI}/login?error=state_mismatch`);
      return;
    }
  }
  
  if (state === null || state !== parsedStateData.state) {
    res.redirect(`${process.env.FRONTEND_URI}/login?error=state_mismatch`);
    return;
  }
  
  res.clearCookie('spotify_auth_state');
  
  try {
    const response = await axios({
      method: 'post',
      url: 'https://accounts.spotify.com/api/token',
      data: querystring.stringify({
        code: code,
        redirect_uri: REDIRECT_URI,
        grant_type: 'authorization_code'
      }),
      headers: {
        'Authorization': 'Basic ' + Buffer.from(CLIENT_ID + ':' + CLIENT_SECRET).toString('base64'),
        'Content-Type': 'application/x-www-form-urlencoded'
      }
    });
    
    const { access_token, refresh_token, expires_in } = response.data;
    const expires_at = Math.floor(Date.now() / 1000) + expires_in;
    
    // Get Spotify user profile
    const userResponse = await axios.get('https://api.spotify.com/v1/me', {
      headers: {
        'Authorization': 'Bearer ' + access_token
      }
    });
    
    const spotifyProfile = userResponse.data;
    
    if (parsedStateData.userId) {
      // User is logged in - connect Spotify to their account
      database.storeOAuthCredentials(
        parsedStateData.userId,
        'spotify',
        spotifyProfile.id,
        access_token,
        refresh_token,
        expires_at,
        'user-read-private user-read-email user-read-recently-played user-read-playback-state user-read-currently-playing user-top-read'
      );
      
      // Update user profile with Spotify data
      database.updateUser(parsedStateData.userId, {
        display_name: spotifyProfile.display_name,
        avatar_url: spotifyProfile.images?.[0]?.url
      }, (err) => {
        if (err) console.error('Error updating user profile:', err);
      });
      
      // Store active session for automatic data collection
      activeSessions.set(spotifyProfile.id, {
        access_token,
        refresh_token,
        last_activity: new Date(),
        user_profile: spotifyProfile
      });
      
      console.log(`✅ Spotify connected for user ID: ${parsedStateData.userId}`);
      res.redirect(`${process.env.FRONTEND_URI}/home?spotify=connected`);
    } else {
      // Legacy flow - redirect to login page
      res.redirect(`${process.env.FRONTEND_URI}/login?spotify=available`);
    }
    
  } catch (error) {
    console.error('Error getting Spotify tokens:', error.response?.data || error.message);
    res.redirect(`${process.env.FRONTEND_URI}/login?error=spotify_auth_failed`);
  }
});

// Get current user profile (updated for new auth system)
app.get('/api/me', authenticateToken, async (req, res) => {
  try {
    database.getUserById(req.user.userId, async (err, user) => {
      if (err || !user) {
        return res.status(404).json({ error: 'User not found' });
      }
      
      // Get OAuth credentials to enhance user profile
      let enhancedUser = { ...user };
      
      // Check for Spotify credentials and get profile if available  
      const spotifyAccessToken = await getValidAccessToken(user.id, 'spotify');
      if (spotifyAccessToken) {
        try {
          const response = await axios.get('https://api.spotify.com/v1/me', {
            headers: {
              'Authorization': 'Bearer ' + spotifyAccessToken
            }
          });
          
          // Update user with Spotify profile data if available
          enhancedUser.display_name = response.data.display_name || user.display_name;
          enhancedUser.images = response.data.images;
          enhancedUser.spotify_connected = true;
          
          // Update active session activity for data collection
          if (activeSessions.has(response.data.id)) {
            const session = activeSessions.get(response.data.id);
            session.last_activity = new Date();
            session.access_token = spotifyAccessToken;
            activeSessions.set(response.data.id, session);
          }
          
        } catch (spotifyError) {
          console.log('Could not fetch Spotify profile:', spotifyError.message);
          enhancedUser.spotify_connected = false;
        }
      } else {
        enhancedUser.spotify_connected = false;
      }
      
      res.json(enhancedUser);
    });
  } catch (error) {
    console.error('Error fetching user profile:', error);
    res.status(500).json({ error: 'Failed to fetch user profile' });
  }
});

// Cache for recently played tracks to avoid API spam
const recentlyPlayedCache = new Map();
const CACHE_DURATION = 5 * 60 * 1000; // 5 minutes

// Clean up stale cache entries every 15 minutes
setInterval(() => {
  const now = Date.now();
  const staleThreshold = now - CACHE_DURATION * 2; // Remove entries older than 10 minutes
  let cleanedCount = 0;
  
  for (const [userId, cached] of recentlyPlayedCache.entries()) {
    if (cached.timestamp < staleThreshold) {
      recentlyPlayedCache.delete(userId);
      cleanedCount++;
    }
  }
  
  if (cleanedCount > 0) {
    console.log(`🧹 Cleaned ${cleanedCount} stale cache entries`);
  }
}, 15 * 60 * 1000);

// Get user's recently played tracks (cached) - updated for new auth system
app.get('/api/recently-played', authenticateToken, async (req, res) => {
  try {
    // Get valid access token (auto-refresh if needed)
    const access_token = await getValidAccessToken(req.user.userId, 'spotify');
    
    if (!access_token) {
      return res.status(401).json({ error: 'Spotify not connected or token refresh failed' });
    }
    
    // Get user profile first to check cache
    const userResponse = await axios.get('https://api.spotify.com/v1/me', {
      headers: {
        'Authorization': 'Bearer ' + access_token
      }
    });
    
    const userId = userResponse.data.id;
    const now = Date.now();
    
    // Check if we have cached data that's still fresh
    if (recentlyPlayedCache.has(userId)) {
      const cached = recentlyPlayedCache.get(userId);
      if (now - cached.timestamp < CACHE_DURATION) {
        console.log(`🚀 Serving cached recently-played for ${userResponse.data.display_name} (${Math.round((now - cached.timestamp) / 1000)}s old)`);
        return res.json(cached.data);
      }
    }
    
    // Cache is stale or doesn't exist, fetch from Spotify
    console.log(`🎵 Fetching fresh recently-played from Spotify for ${userResponse.data.display_name}`);
    const response = await axios.get('https://api.spotify.com/v1/me/player/recently-played', {
      headers: {
        'Authorization': 'Bearer ' + access_token
      },
      params: {
        limit: 50
      }
    });
    
    // Store listening history in database using internal user ID
    if (response.data.items && response.data.items.length > 0) {
      database.storeListeningHistory(req.user.userId, response.data.items);
    }
    
    // Cache the response
    recentlyPlayedCache.set(userId, {
      data: response.data,
      timestamp: now
    });
    
    res.json(response.data);
  } catch (error) {
    console.error('Error fetching recently played:', error.response?.data || error.message);
    if (error.response?.status === 401) {
      return res.status(401).json({ error: 'Token expired' });
    }
    res.status(500).json({ error: 'Failed to fetch recently played tracks' });
  }
});

// Get user's top tracks
app.get('/api/top-tracks', async (req, res) => {
  const access_token = req.cookies.access_token;
  const time_range = req.query.time_range || 'medium_term'; // short_term, medium_term, long_term
  
  if (!access_token) {
    return res.status(401).json({ error: 'No access token' });
  }
  
  try {
    const response = await axios.get('https://api.spotify.com/v1/me/top/tracks', {
      headers: {
        'Authorization': 'Bearer ' + access_token
      },
      params: {
        limit: 50,
        time_range: time_range
      }
    });
    
    res.json(response.data);
  } catch (error) {
    console.error('Error fetching top tracks:', error.response?.data || error.message);
    if (error.response?.status === 401) {
      return res.status(401).json({ error: 'Token expired' });
    }
    res.status(500).json({ error: 'Failed to fetch top tracks' });
  }
});

// Get user's top artists
app.get('/api/top-artists', async (req, res) => {
  const access_token = req.cookies.access_token;
  const time_range = req.query.time_range || 'medium_term';
  
  if (!access_token) {
    return res.status(401).json({ error: 'No access token' });
  }
  
  try {
    const response = await axios.get('https://api.spotify.com/v1/me/top/artists', {
      headers: {
        'Authorization': 'Bearer ' + access_token
      },
      params: {
        limit: 50,
        time_range: time_range
      }
    });
    
    res.json(response.data);
  } catch (error) {
    console.error('Error fetching top artists:', error.response?.data || error.message);
    if (error.response?.status === 401) {
      return res.status(401).json({ error: 'Token expired' });
    }
    res.status(500).json({ error: 'Failed to fetch top artists' });
  }
});

// Logout route (updated for new auth system)
app.post('/api/logout', authenticateToken, async (req, res) => {
  try {
    // Remove from active sessions if user has Spotify connected
    database.getOAuthCredentials(req.user.userId, 'spotify', async (err, spotifyCredentials) => {
      if (!err && spotifyCredentials) {
        try {
          const userResponse = await axios.get('https://api.spotify.com/v1/me', {
            headers: {
              'Authorization': 'Bearer ' + spotifyCredentials.access_token
            }
          });
          
          activeSessions.delete(userResponse.data.id);
          console.log(`🔄 Session removed for user: ${userResponse.data.display_name}`);
        } catch (error) {
          console.log('Could not identify user for session cleanup');
        }
      }
      
      // Clear authentication cookies
      res.clearCookie('auth_token');
      res.clearCookie('access_token'); // Legacy cleanup
      res.clearCookie('refresh_token'); // Legacy cleanup
      res.json({ message: 'Logged out successfully' });
    });
  } catch (error) {
    console.error('Logout error:', error);
    res.status(500).json({ error: 'Logout failed' });
  }
});

// USER AUTHENTICATION ROUTES

// Register new user
app.post('/api/register', async (req, res) => {
  const { email, password, displayName } = req.body;
  
  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required' });
  }
  
  try {
    // Check if user already exists
    database.getUserByEmail(email, async (err, existingUser) => {
      if (err) {
        console.error('Database error:', err);
        return res.status(500).json({ error: 'Internal server error' });
      }
      
      if (existingUser) {
        return res.status(400).json({ error: 'User already exists' });
      }
      
      // Hash password
      const saltRounds = 10;
      const passwordHash = await bcrypt.hash(password, saltRounds);
      
      // Create user
      database.createUser(email, passwordHash, displayName || email.split('@')[0], (err, user) => {
        if (err) {
          console.error('Error creating user:', err);
          return res.status(500).json({ error: 'Failed to create user' });
        }
        
        // Generate JWT token
        const token = jwt.sign(
          { userId: user.id, email: user.email },
          JWT_SECRET,
          { expiresIn: '24h' }
        );
        
        // Set HTTP-only cookie
        res.cookie('auth_token', token, {
          httpOnly: true,
          secure: process.env.NODE_ENV === 'production',
          sameSite: 'lax',
          maxAge: 24 * 60 * 60 * 1000 // 24 hours
        });
        
        res.json({
          user: {
            id: user.id,
            email: user.email,
            display_name: user.display_name
          }
        });
      });
    });
  } catch (error) {
    console.error('Registration error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Login user
app.post('/api/login', async (req, res) => {
  const { email, password } = req.body;
  
  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required' });
  }
  
  try {
    database.getUserByEmail(email, async (err, user) => {
      if (err) {
        console.error('Database error:', err);
        return res.status(500).json({ error: 'Internal server error' });
      }
      
      if (!user) {
        return res.status(401).json({ error: 'Invalid credentials' });
      }
      
      // Check password
      const isValidPassword = await bcrypt.compare(password, user.password_hash);
      if (!isValidPassword) {
        return res.status(401).json({ error: 'Invalid credentials' });
      }
      
      // Generate JWT token
      const token = jwt.sign(
        { userId: user.id, email: user.email },
        JWT_SECRET,
        { expiresIn: '24h' }
      );
      
              // Set HTTP-only cookie
        res.cookie('auth_token', token, {
          httpOnly: true,
          secure: process.env.NODE_ENV === 'production',
          sameSite: 'lax',
          maxAge: 24 * 60 * 60 * 1000 // 24 hours
        });
      
      res.json({
        user: {
          id: user.id,
          email: user.email,
          display_name: user.display_name,
          avatar_url: user.avatar_url
        }
      });
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Check auth status (updated to use new token system)
app.get('/api/auth-status', (req, res) => {
  const token = req.cookies.auth_token;
  
  if (!token) {
    return res.json({ authenticated: false });
  }
  
  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) {
      return res.json({ authenticated: false });
    }
    res.json({ authenticated: true, userId: user.userId });
  });
});

// NEW DATABASE-POWERED ENDPOINTS

// Get top tracks with actual play counts from our database (updated for new auth system)
app.get('/api/db-top-tracks', authenticateToken, async (req, res) => {
  const time_range = req.query.time_range || 'medium_term';
  
  try {
    // Get play counts from database using the new user ID
    database.getTrackPlayCounts(req.user.userId, time_range, (err, tracks) => {
      if (err) {
        console.error('Database error:', err);
        return res.status(500).json({ error: 'Failed to fetch track play counts' });
      }
      
      res.json({ items: tracks || [] });
    });
  } catch (error) {
    console.error('Error fetching database top tracks:', error.response?.data || error.message);
    if (error.response?.status === 401) {
      return res.status(401).json({ error: 'Token expired' });
    }
    res.status(500).json({ error: 'Failed to fetch top tracks from database' });
  }
});

// Get top artists with actual play counts from our database (updated for new auth system)
app.get('/api/db-top-artists', authenticateToken, async (req, res) => {
  const time_range = req.query.time_range || 'medium_term';
  
  try {
    // Get play counts from database using the new user ID
    database.getArtistPlayCounts(req.user.userId, time_range, (err, artists) => {
      if (err) {
        console.error('Database error:', err);
        return res.status(500).json({ error: 'Failed to fetch artist play counts' });
      }
      
      res.json({ items: artists || [] });
    });
  } catch (error) {
    console.error('Error fetching database top artists:', error.response?.data || error.message);
    if (error.response?.status === 401) {
      return res.status(401).json({ error: 'Token expired' });
    }
    res.status(500).json({ error: 'Failed to fetch top artists from database' });
  }
});

// Get comprehensive listening stats (updated for new auth system)
app.get('/api/listening-stats', authenticateToken, async (req, res) => {
  try {
    // Get stats from database using the new user ID
    database.getListeningStats(req.user.userId, (err, stats) => {
      if (err) {
        console.error('Database error:', err);
        return res.status(500).json({ error: 'Failed to fetch listening stats' });
      }
      
      // Format listening time
      if (stats && stats.total_listening_time_ms) {
        const hours = Math.floor(stats.total_listening_time_ms / (1000 * 60 * 60));
        const minutes = Math.floor((stats.total_listening_time_ms % (1000 * 60 * 60)) / (1000 * 60));
        stats.formatted_listening_time = `${hours}h ${minutes}m`;
      }
      
      res.json(stats || {});
    });
  } catch (error) {
    console.error('Error fetching listening stats:', error.response?.data || error.message);
    if (error.response?.status === 401) {
      return res.status(401).json({ error: 'Token expired' });
    }
    res.status(500).json({ error: 'Failed to fetch listening stats' });
  }
});

// Get heatmap data for listening activity (updated for new auth system)
app.get('/api/heatmap-data', authenticateToken, async (req, res) => {
  const timezone = req.query.timezone || 'America/Denver'; // Default to MST
  
  try {
    // Get heatmap data from database with timezone using the new user ID
    database.getHeatmapData(req.user.userId, timezone, (err, data) => {
      if (err) {
        console.error('Database error:', err);
        return res.status(500).json({ error: 'Failed to fetch heatmap data' });
      }
      
      res.json({ data: data || [] });
    });
  } catch (error) {
    console.error('Error fetching heatmap data:', error.message);
    res.status(500).json({ error: 'Failed to fetch heatmap data' });
  }
});

// Get spatial heatmap data for listening activity (day of week vs hour of day)
app.get('/api/spatial-heatmap-data', authenticateToken, async (req, res) => {
  const timezone = req.query.timezone || 'America/Denver'; // Default to MST
  const timeRange = req.query.time_range || 'medium_term';
  
  try {
    // Get spatial heatmap data from database with timezone and time range using the new user ID
    database.getSpatialHeatmapData(req.user.userId, timezone, timeRange, (err, data) => {
      if (err) {
        console.error('Database error:', err);
        return res.status(500).json({ error: 'Failed to fetch spatial heatmap data' });
      }
      
      res.json({ data: data || {} });
    });
  } catch (error) {
    console.error('Error fetching spatial heatmap data:', error.message);
    res.status(500).json({ error: 'Failed to fetch spatial heatmap data' });
  }
});

// Manual data collection endpoint (updated for new auth system)
app.post('/api/collect-listening-data', authenticateToken, async (req, res) => {
  try {
    // Get valid access token (auto-refresh if needed)
    const access_token = await getValidAccessToken(req.user.userId, 'spotify');
    
    if (!access_token) {
      return res.status(401).json({ error: 'Spotify not connected or token refresh failed' });
    }
    
    // Get user profile
    const userResponse = await axios.get('https://api.spotify.com/v1/me', {
      headers: {
        'Authorization': 'Bearer ' + access_token
      }
    });
    
    // Get recently played tracks
    const tracksResponse = await axios.get('https://api.spotify.com/v1/me/player/recently-played', {
      headers: {
        'Authorization': 'Bearer ' + access_token
      },
      params: {
        limit: 50
      }
    });
    
    // Store in database using internal user ID (not Spotify user ID)
    if (tracksResponse.data.items && tracksResponse.data.items.length > 0) {
      database.storeListeningHistory(req.user.userId, tracksResponse.data.items);
      res.json({ 
        message: `Collected ${tracksResponse.data.items.length} tracks`,
        tracks_collected: tracksResponse.data.items.length
      });
    } else {
      res.json({ message: 'No new tracks to collect' });
    }
  } catch (error) {
    console.error('Error collecting listening data:', error.response?.data || error.message);
    res.status(500).json({ error: 'Failed to collect listening data' });
  }
});

// Debug endpoint to check active sessions (remove in production)
app.get('/api/active-sessions', (req, res) => {
  const sessions = Array.from(activeSessions.entries()).map(([userId, session]) => ({
    userId,
    displayName: session.user_profile.display_name,
    lastActivity: session.last_activity,
    hoursSinceActivity: Math.round((new Date() - new Date(session.last_activity)) / (1000 * 60 * 60))
  }));
  
  res.json({
    activeSessionCount: activeSessions.size,
    sessions: sessions
  });
});

// STRAVA API ENDPOINTS

// Connect Strava to user account
app.get('/api/connect/strava', authenticateToken, (req, res) => {
  if (!STRAVA_CLIENT_ID) {
    return res.status(500).json({ error: 'Strava client ID not configured' });
  }

  const state = generateRandomString(16);
  const scope = 'read,activity:read_all';
  
  // Store state with user ID for validation
  res.cookie('strava_auth_state', JSON.stringify({ state, userId: req.user.userId }));
  
  const queryParams = querystring.stringify({
    client_id: STRAVA_CLIENT_ID,
    redirect_uri: STRAVA_REDIRECT_URI,
    response_type: 'code',
    approval_prompt: 'auto',
    scope: scope,
    state: state
  });
  
  res.redirect(`https://www.strava.com/oauth/authorize?${queryParams}`);
});

// Legacy Strava auth route (for backward compatibility)
app.get('/api/strava/auth', authenticateToken, (req, res) => {
  res.redirect('/api/connect/strava');
});

// Strava OAuth callback - handles Strava's response
app.get('/strava/callback', async (req, res) => {
  const code = req.query.code || null;
  const state = req.query.state || null;
  const storedStateData = req.cookies ? req.cookies['strava_auth_state'] : null;
  
  let parsedStateData;
  try {
    parsedStateData = JSON.parse(storedStateData);
  } catch (error) {
    // Handle legacy state format
    if (storedStateData && typeof storedStateData === 'string') {
      parsedStateData = { state: storedStateData, userId: null };
    } else {
      res.redirect(`${process.env.FRONTEND_URI}/home?error=strava_state_mismatch`);
      return;
    }
  }
  
  if (state === null || state !== parsedStateData.state) {
    res.redirect(`${process.env.FRONTEND_URI}/home?error=strava_state_mismatch`);
    return;
  }
  
  res.clearCookie('strava_auth_state');
  
  try {
    const response = await axios({
      method: 'post',
      url: 'https://www.strava.com/api/v3/oauth/token',
      data: {
        client_id: STRAVA_CLIENT_ID,
        client_secret: STRAVA_CLIENT_SECRET,
        code: code,
        grant_type: 'authorization_code'
      }
    });
    
    const { access_token, refresh_token, expires_at, athlete } = response.data;
    
    if (parsedStateData.userId) {
      // User is logged in - connect Strava to their account
      database.storeOAuthCredentials(
        parsedStateData.userId,
        'strava',
        athlete.id.toString(),
        access_token,
        refresh_token,
        expires_at,
        'read,activity:read_all'
      );
      
      console.log(`✅ Strava connected for user ID: ${parsedStateData.userId}`);
      res.redirect(`${process.env.FRONTEND_URI}/home?strava=connected`);
    } else {
      // Legacy flow - redirect with error
      res.redirect(`${process.env.FRONTEND_URI}/home?error=strava_no_user_session`);
    }
    
  } catch (error) {
    console.error('Error getting Strava tokens:', error.response?.data || error.message);
    res.redirect(`${process.env.FRONTEND_URI}/home?error=strava_auth_failed`);
  }
});

// Check Spotify authentication status (new endpoint)
app.get('/api/spotify-auth-status', authenticateToken, async (req, res) => {
  try {
    // First check if we have credentials at all
    database.getOAuthCredentials(req.user.userId, 'spotify', async (err, credentials) => {
      if (err || !credentials) {
        return res.json({ connected: false });
      }
      
      const now = Math.floor(Date.now() / 1000);
      
      // If token is expired or expires soon (within 5 minutes), try to refresh
      if (credentials.expires_at && credentials.expires_at <= now + 300) {
        console.log(`🔄 Refreshing expired Spotify token for user ${req.user.userId}`);
        
        const newAccessToken = await refreshSpotifyToken(req.user.userId, credentials.refresh_token);
        if (newAccessToken) {
          console.log(`✅ Successfully refreshed Spotify token for user ${req.user.userId}`);
          return res.json({ connected: true });
        } else {
          console.log(`❌ Failed to refresh Spotify token for user ${req.user.userId}`);
          return res.json({ connected: false });
        }
      }
      
      // Token is still valid
      res.json({ connected: true });
    });
  } catch (error) {
    console.error('Error checking Spotify credentials:', error);
    res.json({ connected: false });
  }
});

// Check Strava authentication status (updated for new auth system)
app.get('/api/strava-auth-status', authenticateToken, async (req, res) => {
  try {
    // First check if we have credentials at all
    database.getOAuthCredentials(req.user.userId, 'strava', async (err, credentials) => {
      if (err || !credentials) {
        return res.json({ connected: false });
      }
      
      const now = Math.floor(Date.now() / 1000);
      
      // If token is expired or expires soon (within 5 minutes), try to refresh
      if (credentials.expires_at && credentials.expires_at <= now + 300) {
        console.log(`🔄 Refreshing expired Strava token for user ${req.user.userId}`);
        
        const newAccessToken = await refreshStravaToken(req.user.userId, credentials.refresh_token);
        if (newAccessToken) {
          console.log(`✅ Successfully refreshed Strava token for user ${req.user.userId}`);
          return res.json({ connected: true });
        } else {
          console.log(`❌ Failed to refresh Strava token for user ${req.user.userId}`);
          return res.json({ connected: false });
        }
      }
      
      // Token is still valid
      res.json({ connected: true });
    });
  } catch (error) {
    console.error('Error checking Strava credentials:', error);
    res.json({ connected: false });
  }
});

// Get Strava workout stats (updated for new auth system)
app.get('/api/strava-stats', authenticateToken, async (req, res) => {
  const time_range = req.query.time_range || 'medium_term';
  
  try {
    // Get stats from database using the new user ID
    database.getStravaStats(req.user.userId, time_range, (err, stats) => {
      if (err) {
        console.error('Database error:', err);
        return res.status(500).json({ error: 'Failed to fetch workout stats' });
      }
      
      // Format dates if they exist
      if (stats && stats.first_activity) {
        stats.first_activity = new Date(stats.first_activity).toISOString().split('T')[0];
      }
      if (stats && stats.last_activity) {
        stats.last_activity = new Date(stats.last_activity).toISOString().split('T')[0];
      }
      
      res.json(stats || {});
    });
  } catch (error) {
    console.error('Error fetching Strava stats:', error.response?.data || error.message);
    if (error.response?.status === 401) {
      return res.status(401).json({ error: 'Token expired' });
    }
    res.status(500).json({ error: 'Failed to fetch workout stats' });
  }
});

// Get Strava heatmap data (updated for new auth system)
app.get('/api/strava-heatmap-data', authenticateToken, async (req, res) => {
  const timezone = req.query.timezone || 'America/Denver';
  
  try {
    // Get heatmap data from database using the new user ID
    database.getStravaHeatmapData(req.user.userId, timezone, (err, data) => {
      if (err) {
        console.error('Database error:', err);
        return res.status(500).json({ error: 'Failed to fetch workout heatmap data' });
      }
      
      res.json({ data: data || {} });
    });
  } catch (error) {
    console.error('Error fetching Strava heatmap data:', error.response?.data || error.message);
    if (error.response?.status === 401) {
      return res.status(401).json({ error: 'Token expired' });
    }
    res.status(500).json({ error: 'Failed to fetch workout heatmap data' });
  }
});

// Trigger endpoint for external data collector service
app.post('/api/trigger-auto-collection', async (req, res) => {
  try {
    console.log('🔄 External trigger for auto-collection received');
    await autoCollectDataForAllUsers();
    await collectStravaDataForAllUsers();
    res.json({ 
      success: true, 
      message: 'Data collection triggered successfully',
      activeUsers: activeSessions.size
    });
  } catch (error) {
    console.error('Error in triggered auto-collection:', error);
    res.status(500).json({ 
      success: false, 
      error: 'Failed to trigger data collection' 
    });
  }
});

// Manual Strava data collection endpoint (historical)
app.post('/api/collect-strava-data', async (req, res) => {
  const access_token = req.cookies.access_token;
  
  if (!access_token) {
    return res.status(401).json({ error: 'No access token' });
  }
  
  try {
    // Get user ID from Spotify token
    const userResponse = await axios.get('https://api.spotify.com/v1/me', {
      headers: {
        'Authorization': 'Bearer ' + access_token
      }
    });
    
    const userId = userResponse.data.id;
    
    // Collect ALL historical Strava data for this user
    console.log(`🚀 Manual collection triggered for user ${userId} - collecting ALL activities`);
    const activitiesCollected = await collectStravaDataForUser(userId, true); // true = historical
    
    res.json({ 
      message: `Collected ${activitiesCollected} activities (full history)`,
      activities_collected: activitiesCollected,
      type: 'historical'
    });
  } catch (error) {
    console.error('Error collecting Strava data:', error);
    res.status(500).json({ error: 'Failed to collect Strava data' });
  }
});

// Debug endpoint for testing (GET version) - Historical collection
app.get('/api/collect-strava-data-debug', async (req, res) => {
  const access_token = req.cookies.access_token;
  
  if (!access_token) {
    return res.status(401).json({ error: 'No access token - make sure you are logged in via Spotify first' });
  }
  
  try {
    // Get user ID from Spotify token
    const userResponse = await axios.get('https://api.spotify.com/v1/me', {
      headers: {
        'Authorization': 'Bearer ' + access_token
      }
    });
    
    const userId = userResponse.data.id;
    console.log(`🔍 Debug: Collecting ALL historical Strava data for user ${userId}`);
    
    // Collect ALL historical Strava data for this user
    const activitiesCollected = await collectStravaDataForUser(userId, true); // true = historical
    
    res.json({ 
      message: `Collected ${activitiesCollected} activities (full history) for user ${userId}`,
      activities_collected: activitiesCollected,
      user_id: userId,
      type: 'historical'
    });
  } catch (error) {
    console.error('Error collecting Strava data:', error);
    res.status(500).json({ error: 'Failed to collect Strava data', details: error.message });
  }
});

// AUTOMATIC DATA COLLECTION FUNCTIONS

async function collectDataForUser(userId, session) {
  try {
    console.log(`🔄 Auto-collecting data for user: ${session.user_profile.display_name}`);
    
    // Get recently played tracks
    const response = await axios.get('https://api.spotify.com/v1/me/player/recently-played', {
      headers: {
        'Authorization': 'Bearer ' + session.access_token
      },
      params: {
        limit: 50
      }
    });
    
    // Store in database if we have tracks
    if (response.data.items && response.data.items.length > 0) {
      database.storeListeningHistory(userId, response.data.items);
      console.log(`✅ Auto-collected ${response.data.items.length} tracks for ${session.user_profile.display_name}`);
      return response.data.items.length;
    } else {
      console.log(`ℹ️  No new tracks to collect for ${session.user_profile.display_name}`);
      return 0;
    }
  } catch (error) {
    console.error(`❌ Error auto-collecting data for user ${session.user_profile.display_name}:`, error.response?.data || error.message);
    
    // If token expired, remove from active sessions
    if (error.response?.status === 401) {
      console.log(`🔑 Removing expired session for ${session.user_profile.display_name}`);
      activeSessions.delete(userId);
    }
    return 0;
  }
}

async function autoCollectDataForAllUsers() {
  const activeUserCount = activeSessions.size;
  
  if (activeUserCount === 0) {
    console.log('📊 Auto-collection: No active users to collect data for');
    return;
  }
  
  console.log(`🚀 Starting auto-collection for ${activeUserCount} active users...`);
  
  let totalTracksCollected = 0;
  let successfulCollections = 0;
  
  for (const [userId, session] of activeSessions.entries()) {
    // Only collect data for users who have been active recently (within last 7 days)
    const lastActivity = new Date(session.last_activity);
    const now = new Date();
    const hoursSinceActivity = (now - lastActivity) / (1000 * 60 * 60);
    
    if (hoursSinceActivity > 168) { // 7 days × 24 hours = 168 hours
      console.log(`⏰ Skipping ${session.user_profile.display_name} - inactive for ${Math.round(hoursSinceActivity)} hours`);
      continue;
    }
    
    const tracksCollected = await collectDataForUser(userId, session);
    if (tracksCollected > 0) {
      successfulCollections++;
      totalTracksCollected += tracksCollected;
    }
    
    // Small delay between users to be respectful to Spotify's API
    await new Promise(resolve => setTimeout(resolve, 1000));
  }
  
  console.log(`🎉 Auto-collection complete: ${totalTracksCollected} tracks from ${successfulCollections} users`);
}

// TOKEN REFRESH FUNCTIONS

// Helper function to get valid access token (auto-refresh if needed)
async function getValidAccessToken(userId, provider) {
  return new Promise((resolve, reject) => {
    database.getOAuthCredentials(userId, provider, async (err, credentials) => {
      if (err || !credentials) {
        return resolve(null);
      }
      
      const now = Math.floor(Date.now() / 1000);
      
      // If token is expired or expires soon (within 5 minutes), try to refresh
      if (credentials.expires_at && credentials.expires_at <= now + 300) {
        console.log(`🔄 Auto-refreshing expired ${provider} token for user ${userId}`);
        
        let newAccessToken;
        if (provider === 'spotify') {
          newAccessToken = await refreshSpotifyToken(userId, credentials.refresh_token);
        } else if (provider === 'strava') {
          newAccessToken = await refreshStravaToken(userId, credentials.refresh_token);
        }
        
        if (newAccessToken) {
          console.log(`✅ Successfully auto-refreshed ${provider} token for user ${userId}`);
          return resolve(newAccessToken);
        } else {
          console.log(`❌ Failed to auto-refresh ${provider} token for user ${userId}`);
          return resolve(null);
        }
      }
      
      // Token is still valid
      resolve(credentials.access_token);
    });
  });
}

async function refreshSpotifyToken(userId, refreshToken) {
  try {
    const response = await axios({
      method: 'post',
      url: 'https://accounts.spotify.com/api/token',
      data: querystring.stringify({
        grant_type: 'refresh_token',
        refresh_token: refreshToken
      }),
      headers: {
        'Authorization': 'Basic ' + Buffer.from(CLIENT_ID + ':' + CLIENT_SECRET).toString('base64'),
        'Content-Type': 'application/x-www-form-urlencoded'
      }
    });
    
    const { access_token, refresh_token: newRefreshToken, expires_in } = response.data;
    const expires_at = Math.floor(Date.now() / 1000) + expires_in;
    
    // Get the existing Spotify credentials to preserve the provider_id
    database.getOAuthCredentials(userId, 'spotify', (err, existingCreds) => {
      const providerId = existingCreds ? existingCreds.provider_id : null;
      // Update tokens in database
      database.storeOAuthCredentials(userId, 'spotify', providerId, access_token, newRefreshToken || refreshToken, expires_at, null);
    });
    
    return access_token;
  } catch (error) {
    console.error(`❌ Error refreshing Spotify token for user ${userId}:`, error.response?.data || error.message);
    return null;
  }
}

async function refreshStravaToken(userId, refreshToken) {
  try {
    const response = await axios({
      method: 'post',
      url: 'https://www.strava.com/api/v3/oauth/token',
      data: {
        client_id: STRAVA_CLIENT_ID,
        client_secret: STRAVA_CLIENT_SECRET,
        grant_type: 'refresh_token',
        refresh_token: refreshToken
      }
    });
    
    const { access_token, refresh_token: newRefreshToken, expires_at } = response.data;
    
    // Update tokens in database
    database.storeStravaTokens(userId, access_token, newRefreshToken, expires_at, null);
    
    return access_token;
  } catch (error) {
    console.error(`❌ Error refreshing Strava token for user ${userId}:`, error.response?.data || error.message);
    return null;
  }
}

// STRAVA DATA COLLECTION FUNCTIONS

async function collectStravaDataForUser(userId, isHistorical = false) {
  return new Promise((resolve) => {
    // Use the new OAuth credentials system
    database.getOAuthCredentials(userId, 'strava', async (err, credentials) => {
      if (err || !credentials) {
        console.log(`ℹ️  No Strava credentials found for user ${userId}`);
        return resolve(0);
      }
      
      let accessToken = credentials.access_token;
      const now = Math.floor(Date.now() / 1000);
      
      // Check if token needs refresh
      if (credentials.expires_at <= now + 300) { // Refresh if expires in 5 minutes
        console.log(`🔄 Refreshing Strava token for user ${userId}`);
        accessToken = await refreshStravaToken(userId, credentials.refresh_token);
        if (!accessToken) {
          return resolve(0);
        }
      }
      
      try {
        if (isHistorical) {
          console.log(`📚 Collecting ALL historical Strava activities for user ${userId}`);
          const totalActivities = await collectAllStravaActivities(userId, accessToken);
          resolve(totalActivities);
        } else {
          console.log(`🏃‍♂️ Collecting recent Strava activities for user ${userId}`);
          
          // Get activities from the last 7 days (more frequent collection)
          const sevenDaysAgo = new Date();
          sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
          const after = Math.floor(sevenDaysAgo.getTime() / 1000);
          
          const response = await axios.get('https://www.strava.com/api/v3/athlete/activities', {
            headers: {
              'Authorization': 'Bearer ' + accessToken
            },
            params: {
              after: after,
              per_page: 200
            }
          });
          
          const activities = response.data || [];
          
          if (activities.length > 0) {
            database.storeStravaActivities(userId, activities);
            console.log(`✅ Collected ${activities.length} recent Strava activities for user ${userId}`);
            resolve(activities.length);
          } else {
            console.log(`ℹ️  No new Strava activities for user ${userId}`);
            resolve(0);
          }
        }
      } catch (error) {
        console.error(`❌ Error collecting Strava data for user ${userId}:`, error.response?.data || error.message);
        
        // If token is invalid, we could implement token removal here
        if (error.response?.status === 401) {
          console.log(`🔑 Invalid Strava token for user ${userId} - may need re-authentication`);
        }
        resolve(0);
      }
    });
  });
}

async function collectAllStravaActivities(userId, accessToken) {
  let page = 1;
  let totalActivities = 0;
  let hasMoreData = true;
  
  while (hasMoreData) {
    try {
      console.log(`📄 Fetching page ${page} of activities for user ${userId}`);
      
      const response = await axios.get('https://www.strava.com/api/v3/athlete/activities', {
        headers: {
          'Authorization': 'Bearer ' + accessToken
        },
        params: {
          page: page,
          per_page: 200 // Maximum allowed by Strava
        }
      });
      
      const activities = response.data || [];
      
      if (activities.length === 0) {
        console.log(`📄 No more activities found on page ${page}`);
        hasMoreData = false;
      } else {
        // Store activities in database
        database.storeStravaActivities(userId, activities);
        totalActivities += activities.length;
        
        console.log(`✅ Page ${page}: Collected ${activities.length} activities (Total: ${totalActivities})`);
        
        // If we got less than 200 activities, we've reached the end
        if (activities.length < 200) {
          hasMoreData = false;
        } else {
          page++;
          
          // Add a small delay to respect Strava's rate limits
          // Strava allows 200 requests per 15 minutes, so we'll add a 5-second delay
          console.log(`⏳ Waiting 5 seconds before next page (rate limit protection)...`);
          await new Promise(resolve => setTimeout(resolve, 5000));
        }
      }
    } catch (error) {
      console.error(`❌ Error fetching page ${page} for user ${userId}:`, error.response?.data || error.message);
      
      // If it's a rate limit error, wait longer and retry
      if (error.response?.status === 429) {
        console.log(`⏳ Rate limited. Waiting 60 seconds before retrying...`);
        await new Promise(resolve => setTimeout(resolve, 60000));
        continue; // Retry the same page
      }
      
      // For other errors, stop the collection
      hasMoreData = false;
    }
  }
  
  console.log(`🎉 Historical collection complete for user ${userId}: ${totalActivities} total activities`);
  return totalActivities;
}

async function collectStravaDataForAllUsers() {
  const startTime = new Date();
  console.log(`\n🏃‍♂️ ===== STRAVA DATA COLLECTION STARTED =====`);
  console.log(`🕒 Start time: ${startTime.toLocaleString()}`);
  
  // Get all users with Strava OAuth credentials
  const query = 'SELECT DISTINCT user_id FROM oauth_credentials WHERE provider = ? AND (expires_at IS NULL OR expires_at > ?)';
  const now = Math.floor(Date.now() / 1000);
  
  database.db.all(query, ['strava', now], async (err, rows) => {
    if (err) {
      console.error('❌ Error getting users with Strava credentials:', err);
      return;
    }
    
    if (rows.length === 0) {
      console.log('📊 Strava auto-collection: No users with valid Strava credentials');
      console.log(`🏁 Collection completed in ${Date.now() - startTime.getTime()}ms`);
      return;
    }
    
    console.log(`🚀 Starting Strava auto-collection for ${rows.length} users...`);
    
    let totalActivitiesCollected = 0;
    let successfulCollections = 0;
    let failedCollections = 0;
    
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      console.log(`\n👤 Processing user ${i + 1}/${rows.length} (ID: ${row.user_id})`);
      
      try {
        const activitiesCollected = await collectStravaDataForUser(row.user_id);
        if (activitiesCollected > 0) {
          successfulCollections++;
          totalActivitiesCollected += activitiesCollected;
          console.log(`✅ User ${row.user_id}: ${activitiesCollected} activities collected`);
        } else {
          console.log(`ℹ️  User ${row.user_id}: No new activities`);
        }
      } catch (error) {
        failedCollections++;
        console.error(`❌ User ${row.user_id}: Collection failed -`, error.message);
      }
      
      // Small delay between users to be respectful to Strava's API
      if (i < rows.length - 1) {
        console.log(`⏳ Waiting 2 seconds before next user...`);
        await new Promise(resolve => setTimeout(resolve, 2000));
      }
    }
    
    const endTime = new Date();
    const duration = endTime.getTime() - startTime.getTime();
    
    console.log(`\n🎉 ===== STRAVA DATA COLLECTION COMPLETE =====`);
    console.log(`🕒 End time: ${endTime.toLocaleString()}`);
    console.log(`⏱️  Duration: ${Math.round(duration / 1000)}s`);
    console.log(`📊 Results:`);
    console.log(`   - Total users processed: ${rows.length}`);
    console.log(`   - Successful collections: ${successfulCollections}`);
    console.log(`   - Failed collections: ${failedCollections}`);
    console.log(`   - Total activities collected: ${totalActivitiesCollected}`);
    console.log(`===============================================\n`);
  });
}

// SKI RESORT DATA ENDPOINTS

// Get all ski resorts summary
app.get('/api/ski-resorts', async (req, res) => {
  try {
    // Query the database directly for ski resort data
    const query = `
      SELECT 
        r.resort_key,
        r.name,
        r.country,
        COUNT(DISTINCT sr.id) as total_runs,
        COUNT(DISTINCT CASE WHEN sr.status = 'open' THEN sr.id END) as open_runs,
        COUNT(DISTINCT sl.id) as total_lifts,
        COUNT(DISTINCT CASE WHEN sl.status = 'open' THEN sl.id END) as open_lifts,
        MAX(sr.scraped_at) as last_updated
      FROM ski_resorts r
      LEFT JOIN ski_runs sr ON r.id = sr.resort_id
      LEFT JOIN ski_lifts sl ON r.id = sl.resort_id
      GROUP BY r.id, r.resort_key, r.name, r.country
    `;
    
    database.db.all(query, [], (err, rows) => {
      if (err) {
        console.error('Database error:', err);
        return res.status(500).json({ 
          success: false, 
          error: 'Failed to fetch resort data from database' 
        });
      }
      
      const resorts = rows.map(row => ({
        key: row.resort_key,
        name: row.name,
        country: row.country,
        total_runs: row.total_runs || 0,
        open_runs: row.open_runs || 0,
        total_lifts: row.total_lifts || 0,
        open_lifts: row.open_lifts || 0,
        last_updated: row.last_updated
      }));
      
      // If no resorts in database, return default Valle Nevado
      if (resorts.length === 0) {
        resorts.push({
          key: 'valle_nevado',
          name: 'Valle Nevado',
          country: 'Chile',
          total_runs: 0,
          open_runs: 0,
          total_lifts: 0,
          open_lifts: 0,
          last_updated: null
        });
      }
      
      res.json({
        success: true,
        resorts: resorts
      });
    });
  } catch (error) {
    console.error('Error fetching ski resort data:', error);
    res.status(500).json({ 
      success: false, 
      error: 'Failed to fetch ski resort data' 
    });
  }
});

// Get detailed data for a specific resort
app.get('/api/ski-resorts/:resortKey', async (req, res) => {
  const { resortKey } = req.params;
  
  try {
    // Get resort info
    const resortQuery = 'SELECT * FROM ski_resorts WHERE resort_key = ?';
    
    database.db.get(resortQuery, [resortKey], (err, resort) => {
      if (err) {
        console.error('Database error:', err);
        return res.status(500).json({ 
          success: false, 
          error: 'Failed to fetch resort details from database' 
        });
      }
      
      if (!resort) {
        // Return default Valle Nevado data if not found in database
        if (resortKey === 'valle_nevado') {
          return res.json({
            success: true,
            resort: {
              key: 'valle_nevado',
              name: 'Valle Nevado',
              country: 'Chile',
              url: 'https://www.vallenevado.com/en/slopes/'
            },
            runs: [],
            lifts: [],
            conditions: null
          });
        } else {
          return res.status(404).json({ 
            success: false, 
            error: 'Resort not found' 
          });
        }
      }
      
      const resortId = resort.id;
      
      // Get runs
      const runsQuery = `
        SELECT run_name, difficulty, sector, status, is_groomed, run_type, scraped_at
        FROM ski_runs WHERE resort_id = ?
        ORDER BY sector, run_name
      `;
      
      database.db.all(runsQuery, [resortId], (err, runs) => {
        if (err) {
          console.error('Database error fetching runs:', err);
          runs = [];
        }
        
        // Get lifts
        const liftsQuery = `
          SELECT lift_name, status, lift_type, scraped_at
          FROM ski_lifts WHERE resort_id = ?
          ORDER BY lift_name
        `;
        
        database.db.all(liftsQuery, [resortId], (err, lifts) => {
          if (err) {
            console.error('Database error fetching lifts:', err);
            lifts = [];
          }
          
          // Get latest conditions
          const conditionsQuery = `
            SELECT temperature, weather_condition, snow_depth, new_snow, conditions_data, scraped_at
            FROM resort_conditions WHERE resort_id = ?
            ORDER BY scraped_at DESC LIMIT 1
          `;
          
          database.db.get(conditionsQuery, [resortId], (err, conditions) => {
            if (err) {
              console.error('Database error fetching conditions:', err);
              conditions = null;
            }
            
            const response = {
              success: true,
              resort: {
                key: resort.resort_key,
                name: resort.name,
                country: resort.country,
                url: resort.url
              },
              runs: runs.map(run => ({
                name: run.run_name,
                difficulty: run.difficulty,
                sector: run.sector,
                status: run.status,
                is_groomed: Boolean(run.is_groomed),
                run_type: run.run_type,
                scraped_at: run.scraped_at
              })),
              lifts: lifts.map(lift => ({
                name: lift.lift_name,
                status: lift.status,
                lift_type: lift.lift_type,
                scraped_at: lift.scraped_at
              })),
              conditions: conditions ? {
                temperature: conditions.temperature,
                weather_condition: conditions.weather_condition,
                snow_depth: conditions.snow_depth,
                new_snow: conditions.new_snow,
                additional_data: conditions.conditions_data ? JSON.parse(conditions.conditions_data) : {},
                scraped_at: conditions.scraped_at
              } : null
            };
            
            res.json(response);
          });
        });
      });
    });
  } catch (error) {
    console.error('Error fetching resort details:', error);
    res.status(500).json({ 
      success: false, 
      error: 'Failed to fetch resort details' 
    });
  }
});

// Trigger manual scrape for all resorts
app.post('/api/ski-resorts/scrape', async (req, res) => {
  try {
    // Execute the webscraper in the container
    const { spawn } = require('child_process');
    
    console.log('🎿 Triggering manual webscraper execution...');
    
    // Try to execute the webscraper from the webscraper container
    const pythonProcess = spawn('docker', ['exec', 'music-analytics-webscraper', 'python', 'main.py', '--all'], {
      stdio: 'pipe'
    });
    
    let output = '';
    let error = '';
    
    pythonProcess.stdout.on('data', (data) => {
      const message = data.toString();
      output += message;
      console.log('🎿 Webscraper output:', message);
    });
    
    pythonProcess.stderr.on('data', (data) => {
      const message = data.toString();
      error += message;
      console.error('🎿 Webscraper error:', message);
    });
    
    pythonProcess.on('close', (code) => {
      console.log(`🎿 Webscraper process exited with code ${code}`);
      if (code === 0) {
        console.log('✅ Webscraper executed successfully');
      } else {
        console.log('❌ Webscraper failed:', error);
      }
    });
    
    // Return immediate response
    res.json({
      success: true,
      message: 'Webscraper execution triggered. Check server logs for progress. Refresh the page in a few moments to see updated data.',
      note: 'This may take 30-60 seconds to complete. Check the browser console or server logs for progress.'
    });
    
  } catch (error) {
    console.error('Error triggering webscraper:', error);
    res.status(500).json({ 
      success: false, 
      error: 'Failed to trigger webscraper',
      details: error.message,
      suggestion: 'Check that the webscraper container is running: docker-compose ps'
    });
  }
});

// Trigger scrape for specific resort
app.post('/api/ski-resorts/:resortKey/scrape', async (req, res) => {
  const { resortKey } = req.params;
  
  try {
    // Execute the webscraper for specific resort
    const { spawn } = require('child_process');
    
    console.log(`🎿 Triggering webscraper for ${resortKey}...`);
    
    const pythonProcess = spawn('docker', ['exec', 'music-analytics-webscraper', 'python', 'main.py', '--resort', resortKey], {
      stdio: 'pipe'
    });
    
    let output = '';
    let error = '';
    
    pythonProcess.stdout.on('data', (data) => {
      const message = data.toString();
      output += message;
      console.log(`🎿 Webscraper (${resortKey}) output:`, message);
    });
    
    pythonProcess.stderr.on('data', (data) => {
      const message = data.toString();
      error += message;
      console.error(`🎿 Webscraper (${resortKey}) error:`, message);
    });
    
    pythonProcess.on('close', (code) => {
      console.log(`🎿 Webscraper (${resortKey}) process exited with code ${code}`);
      if (code === 0) {
        console.log(`✅ Webscraper executed successfully for ${resortKey}`);
      } else {
        console.log(`❌ Webscraper failed for ${resortKey}:`, error);
      }
    });
    
    res.json({
      success: true,
      message: `Webscraper execution triggered for ${resortKey}. Check server logs for progress. Refresh the page in a few moments to see updated data.`,
      resort: resortKey,
      note: 'This may take 30-60 seconds to complete. Check the browser console or server logs for progress.'
    });
    
  } catch (error) {
    console.error(`Error triggering webscraper for ${resortKey}:`, error);
    res.status(500).json({ 
      success: false, 
      error: `Failed to trigger webscraper for ${resortKey}`,
      details: error.message,
      suggestion: 'Check that the webscraper container is running: docker-compose ps'
    });
  }
});

// Help endpoint for webscraper debugging
app.get('/api/ski-resorts/help', (req, res) => {
  res.json({
    success: true,
    message: 'Ski Resort Webscraper Help',
    debugging_steps: [
      {
        step: 1,
        action: 'Check if webscraper container is running',
        command: 'docker-compose ps',
        expected: 'music-analytics-webscraper should be "Up"'
      },
      {
        step: 2,
        action: 'Check webscraper logs',
        command: 'docker-compose logs webscraper',
        expected: 'Should show webscraper startup and any error messages'
      },
      {
        step: 3,
        action: 'Test webscraper setup',
        endpoint: 'GET /api/ski-resorts/debug',
        expected: 'Should return container status and test results'
      },
      {
        step: 4,
        action: 'Manually trigger scraper',
        endpoint: 'POST /api/ski-resorts/scrape',
        expected: 'Should execute webscraper and populate database'
      },
      {
        step: 5,
        action: 'Rebuild if needed',
        command: 'docker-compose build webscraper && docker-compose up -d webscraper',
        expected: 'Fresh container with all dependencies'
      }
    ],
    endpoints: {
      'GET /api/ski-resorts': 'Get all resorts summary',
      'GET /api/ski-resorts/valle_nevado': 'Get Valle Nevado details',
      'POST /api/ski-resorts/scrape': 'Trigger manual scrape for all resorts',
      'POST /api/ski-resorts/valle_nevado/scrape': 'Trigger scrape for Valle Nevado',
      'GET /api/ski-resorts/debug': 'Debug webscraper status',
      'GET /api/ski-resorts/help': 'This help message'
    },
    troubleshooting: {
      'No data showing': 'Run POST /api/ski-resorts/scrape to trigger data collection',
      'Container not running': 'Run docker-compose up -d webscraper',
      'Chrome/Chromium issues': 'Check Docker logs - container handles multi-arch automatically',
      'Database empty': 'Webscraper runs every 2 hours automatically, or trigger manually'
    }
  });
});

// CRON JOBS SETUP - Hourly data collection
// Running every hour to ensure fresh data
console.log('⏰ Setting up automatic data collection schedule (every hour)...');

// Every hour at the start of the hour
cron.schedule('0 0 * * * *', () => {
  const now = new Date();
  const hour = now.getHours();
  console.log(`🕐 ${hour}:00 - Running hourly data collection...`);
  autoCollectDataForAllUsers();
}, {
  timezone: "UTC"
});

// Hourly Strava data collection
cron.schedule('0 * * * *', () => {
  const now = new Date();
  const hour = now.getHours();
  console.log(`🏃‍♂️ ${hour}:00 - Running hourly Strava data collection...`);
  collectStravaDataForAllUsers();
}, {
  timezone: "UTC"
});

// Ski resort data collection every 2 hours
cron.schedule('0 */2 * * *', () => {
  const now = new Date();
  const hour = now.getHours();
  console.log(`🎿 ${hour}:00 - Running ski resort data collection...`);
  
  const { spawn } = require('child_process');
  const pythonProcess = spawn('python3', ['../webscraper/main.py', '--all'], {
    cwd: __dirname
  });
  
  pythonProcess.stdout.on('data', (data) => {
    console.log(`🎿 Ski scraper: ${data}`);
  });
  
  pythonProcess.stderr.on('data', (data) => {
    console.error(`🎿 Ski scraper error: ${data}`);
  });
  
  pythonProcess.on('close', (code) => {
    if (code === 0) {
      console.log('🎿 Ski resort data collection completed successfully');
    } else {
      console.error(`🎿 Ski resort data collection failed with code ${code}`);
    }
  });
}, {
  timezone: "UTC"
});

// Clean up inactive sessions every 6 hours
cron.schedule('0 0 */6 * * *', () => {
  console.log('🧹 Cleaning up inactive sessions...');
  const now = new Date();
  let cleanedCount = 0;
  
  for (const [userId, session] of activeSessions.entries()) {
    const lastActivity = new Date(session.last_activity);
    const hoursSinceActivity = (now - lastActivity) / (1000 * 60 * 60);
    
    // Remove sessions inactive for more than 14 days (double the data collection timeout)
    if (hoursSinceActivity > 336) { // 14 days × 24 hours = 336 hours
      activeSessions.delete(userId);
      cleanedCount++;
      console.log(`🗑️  Removed inactive session for ${session.user_profile.display_name} (${Math.round(hoursSinceActivity)}h inactive)`);
    }
  }
  
  console.log(`✨ Session cleanup complete: ${cleanedCount} sessions removed, ${activeSessions.size} remain active`);
}, {
  timezone: "UTC"
});


app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
  console.log(`Make sure to set your environment variables in backend/.env`);
  console.log(`Redirect URI should be: ${REDIRECT_URI}`);
  console.log(`⏰ Automatic data collection scheduled for:`);
  console.log(`   - Spotify: Every hour`);
  console.log(`   - Strava: Every hour`);
  console.log(`🔄 Active sessions will be cleaned up every 6 hours`);
}); 