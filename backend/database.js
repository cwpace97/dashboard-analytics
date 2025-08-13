const sqlite3 = require('sqlite3').verbose();
const path = require('path');

// Use environment variable for database path, fallback to local path
// In Docker, the backend directory is mounted to /app/data, so the database is at /app/data/listening_history.db
const dbPath = process.env.DATABASE_PATH || path.join(__dirname, 'listening_history.db');

// Ensure the directory exists
const fs = require('fs');
const dbDir = path.dirname(dbPath);
if (!fs.existsSync(dbDir)) {
  fs.mkdirSync(dbDir, { recursive: true });
}

// Create or connect to SQLite database
const db = new sqlite3.Database(dbPath, (err) => {
  if (err) {
    console.error('Error opening database:', err.message);
  } else {
    console.log('Connected to SQLite database');
  }
});

class Database {
  constructor() {
    this.db = db; // Use the already created database connection
    this.createTables();
  }

  createTables() {
    // Create users table for email/password authentication
    const createUsersTable = `
      CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        email TEXT UNIQUE NOT NULL,
        password_hash TEXT NOT NULL,
        display_name TEXT,
        avatar_url TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `;

    // Create oauth_credentials table for storing OAuth tokens
    const createOAuthCredentialsTable = `
      CREATE TABLE IF NOT EXISTS oauth_credentials (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        provider TEXT NOT NULL,
        provider_user_id TEXT,
        access_token TEXT NOT NULL,
        refresh_token TEXT,
        expires_at INTEGER,
        token_type TEXT DEFAULT 'Bearer',
        scope TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users (id),
        UNIQUE(user_id, provider)
      )
    `;

    // Update listening_history table to reference users.id instead of spotify user_id
    const createListeningHistoryTable = `
      CREATE TABLE IF NOT EXISTS listening_history (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        track_id TEXT NOT NULL,
        track_name TEXT NOT NULL,
        artist_name TEXT NOT NULL,
        album_name TEXT NOT NULL,
        track_duration_ms INTEGER,
        played_at DATETIME NOT NULL,
        track_popularity INTEGER,
        album_image_url TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users (id),
        UNIQUE(user_id, track_id, played_at)
      )
    `;

    // Update strava_activities table to reference users.id
    const createStravaActivitiesTable = `
      CREATE TABLE IF NOT EXISTS strava_activities (
        id INTEGER PRIMARY KEY,
        user_id INTEGER NOT NULL,
        name TEXT NOT NULL,
        type TEXT NOT NULL,
        distance REAL,
        moving_time INTEGER,
        elapsed_time INTEGER,
        total_elevation_gain REAL,
        start_date DATETIME NOT NULL,
        start_date_local DATETIME NOT NULL,
        timezone TEXT,
        start_latlng TEXT,
        end_latlng TEXT,
        average_speed REAL,
        max_speed REAL,
        calories REAL,
        device_name TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users (id),
        UNIQUE(id, user_id)
      )
    `;

    // Remove the old strava_tokens table as we'll use oauth_credentials instead
    const dropStravaTokensTable = `DROP TABLE IF EXISTS strava_tokens`;

    // Create play_counts view for easy querying
    const createPlayCountsView = `
      CREATE VIEW IF NOT EXISTS play_counts AS
      SELECT 
        user_id,
        track_id,
        track_name,
        artist_name,
        album_name,
        track_duration_ms,
        track_popularity,
        album_image_url,
        COUNT(*) as play_count,
        MAX(played_at) as last_played,
        MIN(played_at) as first_played
      FROM listening_history 
      GROUP BY user_id, track_id
    `;

    // Create artist_play_counts view
    const createArtistPlayCountsView = `
      CREATE VIEW IF NOT EXISTS artist_play_counts AS
      SELECT 
        user_id,
        artist_name,
        COUNT(*) as total_plays,
        COUNT(DISTINCT track_id) as unique_tracks,
        MAX(played_at) as last_played,
        MIN(played_at) as first_played
      FROM listening_history 
      GROUP BY user_id, artist_name
    `;

    this.db.run(createUsersTable, (err) => {
      if (err) console.error('Error creating users table:', err.message);
    });

    this.db.run(createOAuthCredentialsTable, (err) => {
      if (err) console.error('Error creating oauth_credentials table:', err.message);
    });

    this.db.run(createListeningHistoryTable, (err) => {
      if (err) console.error('Error creating listening_history table:', err.message);
    });

    this.db.run(createStravaActivitiesTable, (err) => {
      if (err) console.error('Error creating strava_activities table:', err.message);
    });

    this.db.run(dropStravaTokensTable, (err) => {
      if (err) console.error('Error dropping strava_tokens table:', err.message);
    });

    this.db.run(createPlayCountsView, (err) => {
      if (err) console.error('Error creating play_counts view:', err.message);
    });

    this.db.run(createArtistPlayCountsView, (err) => {
      if (err) console.error('Error creating artist_play_counts view:', err.message);
    });

    // Create ski resort tables
    this.createSkiResortTables();
  }

  createSkiResortTables() {
    // Ski resorts table
    const createSkiResortsTable = `
      CREATE TABLE IF NOT EXISTS ski_resorts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        resort_key TEXT UNIQUE NOT NULL,
        name TEXT NOT NULL,
        url TEXT NOT NULL,
        country TEXT,
        timezone TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `;

    // Ski runs table
    const createSkiRunsTable = `
      CREATE TABLE IF NOT EXISTS ski_runs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        resort_id INTEGER,
        run_name TEXT NOT NULL,
        difficulty TEXT,
        sector TEXT,
        status TEXT,
        is_groomed BOOLEAN DEFAULT 0,
        run_type TEXT DEFAULT 'slope',
        scraped_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (resort_id) REFERENCES ski_resorts (id)
      )
    `;

    // Ski lifts table
    const createSkiLiftsTable = `
      CREATE TABLE IF NOT EXISTS ski_lifts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        resort_id INTEGER,
        lift_name TEXT NOT NULL,
        status TEXT,
        lift_type TEXT,
        scraped_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (resort_id) REFERENCES ski_resorts (id)
      )
    `;

    // Resort conditions table
    const createResortConditionsTable = `
      CREATE TABLE IF NOT EXISTS resort_conditions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        resort_id INTEGER,
        temperature REAL,
        weather_condition TEXT,
        snow_depth REAL,
        new_snow REAL,
        conditions_data TEXT,
        scraped_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (resort_id) REFERENCES ski_resorts (id)
      )
    `;

    // Scraping logs table
    const createScrapingLogsTable = `
      CREATE TABLE IF NOT EXISTS scraping_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        resort_id INTEGER,
        scrape_type TEXT,
        status TEXT,
        runs_found INTEGER DEFAULT 0,
        lifts_found INTEGER DEFAULT 0,
        error_message TEXT,
        scraped_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (resort_id) REFERENCES ski_resorts (id)
      )
    `;

    this.db.run(createSkiResortsTable, (err) => {
      if (err) console.error('Error creating ski_resorts table:', err.message);
    });

    this.db.run(createSkiRunsTable, (err) => {
      if (err) console.error('Error creating ski_runs table:', err.message);
    });

    this.db.run(createSkiLiftsTable, (err) => {
      if (err) console.error('Error creating ski_lifts table:', err.message);
    });

    this.db.run(createResortConditionsTable, (err) => {
      if (err) console.error('Error creating resort_conditions table:', err.message);
    });

    this.db.run(createScrapingLogsTable, (err) => {
      if (err) console.error('Error creating scraping_logs table:', err.message);
    });
  }

  // Store listening history
  storeListeningHistory(userId, tracks) {
    const stmt = this.db.prepare(`
      INSERT OR IGNORE INTO listening_history 
      (user_id, track_id, track_name, artist_name, album_name, track_duration_ms, played_at, track_popularity, album_image_url)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    let insertCount = 0;
    tracks.forEach(item => {
      const track = item.track;
      const playedAt = item.played_at;
      
      stmt.run([
        userId,
        track.id,
        track.name,
        track.artists.map(a => a.name).join(', '),
        track.album.name,
        track.duration_ms,
        playedAt,
        track.popularity,
        track.album.images[0]?.url || null
      ], function(err) {
        if (err) {
          console.error('Error inserting track:', err.message);
        } else if (this.changes > 0) {
          insertCount++;
        }
      });
    });

    stmt.finalize(() => {
      if (insertCount > 0) {
        console.log(`📊 Stored ${insertCount} new listening records for user ${userId}`);
      } else {
        console.log(`✅ No new tracks to store for user ${userId} (${tracks.length} tracks checked)`);
      }
    });
  }

  // Get play counts for tracks
  getTrackPlayCounts(userId, timeRange = null, callback) {
    let query = `
      SELECT * FROM play_counts 
      WHERE user_id = ?
    `;
    let params = [userId];

    if (timeRange) {
      const days = this.getTimeRangeDays(timeRange);
      query += ` AND last_played >= datetime('now', '-${days} days')`;
    }

    query += ` ORDER BY play_count DESC, last_played DESC LIMIT 50`;

    this.db.all(query, params, callback);
  }

  // Get play counts for artists
  getArtistPlayCounts(userId, timeRange = null, callback) {
    let query = `
      SELECT * FROM artist_play_counts 
      WHERE user_id = ?
    `;
    let params = [userId];

    if (timeRange) {
      const days = this.getTimeRangeDays(timeRange);
      query += ` AND last_played >= datetime('now', '-${days} days')`;
    }

    query += ` ORDER BY total_plays DESC, last_played DESC LIMIT 50`;

    this.db.all(query, params, callback);
  }

  // Get listening history for a date range
  getListeningHistory(userId, startDate, endDate, callback) {
    const query = `
      SELECT * FROM listening_history 
      WHERE user_id = ? AND played_at BETWEEN ? AND ?
      ORDER BY played_at DESC
    `;
    
    this.db.all(query, [userId, startDate, endDate], callback);
  }

  // Get total listening stats
  getListeningStats(userId, callback) {
    const query = `
      SELECT 
        COUNT(*) as total_plays,
        COUNT(DISTINCT track_id) as unique_tracks,
        COUNT(DISTINCT artist_name) as unique_artists,
        SUM(track_duration_ms) as total_listening_time_ms,
        MAX(played_at) as last_activity,
        MIN(played_at) as first_activity
      FROM listening_history 
      WHERE user_id = ?
    `;
    
    this.db.get(query, [userId], callback);
  }

  getTimeRangeDays(timeRange) {
    switch (timeRange) {
      case 'short_term': return 28; // ~4 weeks
      case 'medium_term': return 180; // ~6 months
      case 'long_term': return 365 * 2; // 2 years
      default: return 180;
    }
  }

  // Get heatmap data grouped by date
  getHeatmapData(userId, timezone = 'America/Denver', callback) {
    // If timezone is not provided or invalid, default to MST (Mountain Time)
    const validTimezone = timezone || 'America/Denver';
    
    // Calculate timezone offset in minutes
    let offsetMinutes = -420; // Default to MST (UTC-7)
    
    try {
      if (validTimezone === 'America/Denver' || validTimezone === 'MST' || validTimezone === 'MDT') {
        // For Mountain Time, check if we're in daylight saving time
        const now = new Date();
        const year = now.getFullYear();
        
        // DST in US: Second Sunday in March to First Sunday in November
        const dstStart = new Date(year, 2, 14 - new Date(year, 2, 14).getDay());
        const dstEnd = new Date(year, 10, 7 - new Date(year, 10, 7).getDay());
        
        const isDST = now >= dstStart && now < dstEnd;
        offsetMinutes = isDST ? -360 : -420; // MDT (UTC-6) or MST (UTC-7)
      } else {
        // For other timezones, try to calculate the offset
        try {
          const testDate = new Date();
          const utcTime = testDate.getTime() + (testDate.getTimezoneOffset() * 60000);
          const targetTime = new Date(testDate.toLocaleString('en-US', { timeZone: validTimezone })).getTime();
          offsetMinutes = Math.round((targetTime - utcTime) / (1000 * 60));
        } catch (e) {
          console.warn(`Could not determine offset for timezone ${validTimezone}, using MST`);
          offsetMinutes = -420;
        }
      }
    } catch (e) {
      console.warn(`Error calculating timezone offset, using MST: ${e.message}`);
      offsetMinutes = -420;
    }
    
    const offsetHours = Math.floor(Math.abs(offsetMinutes) / 60);
    const offsetMins = Math.abs(offsetMinutes) % 60;
    const offsetSign = offsetMinutes < 0 ? '-' : '+';
    const offsetString = `${offsetSign}${offsetHours.toString().padStart(2, '0')}:${offsetMins.toString().padStart(2, '0')}`;
    
    const query = `
      SELECT 
        DATE(datetime(played_at, '${offsetString}')) as date,
        COUNT(*) as play_count
      FROM listening_history 
      WHERE user_id = ?
      GROUP BY DATE(datetime(played_at, '${offsetString}'))
      ORDER BY date
    `;
    
    this.db.all(query, [userId], (err, rows) => {
      if (err) {
        return callback(err);
      }
      
      // Convert to object for easier lookup
      const heatmapData = {};
      rows.forEach(row => {
        heatmapData[row.date] = row.play_count;
      });
      
      callback(null, heatmapData);
    });
  }

  // Get spatial heatmap data grouped by day of week and hour
  getSpatialHeatmapData(userId, timezone = 'America/Denver', timeRange = 'medium_term', callback) {
    // If timezone is not provided or invalid, default to MST (Mountain Time)
    const validTimezone = timezone || 'America/Denver';
    
    // Calculate timezone offset in minutes
    let offsetMinutes = -420; // Default to MST (UTC-7)
    
    try {
      if (validTimezone === 'America/Denver' || validTimezone === 'MST' || validTimezone === 'MDT') {
        // For Mountain Time, check if we're in daylight saving time
        const now = new Date();
        const year = now.getFullYear();
        
        // DST in US: Second Sunday in March to First Sunday in November
        const dstStart = new Date(year, 2, 14 - new Date(year, 2, 14).getDay());
        const dstEnd = new Date(year, 10, 7 - new Date(year, 10, 7).getDay());
        
        const isDST = now >= dstStart && now < dstEnd;
        offsetMinutes = isDST ? -360 : -420; // MDT (UTC-6) or MST (UTC-7)
      } else {
        // For other timezones, try to calculate the offset
        try {
          const testDate = new Date();
          const utcTime = testDate.getTime() + (testDate.getTimezoneOffset() * 60000);
          const targetTime = new Date(testDate.toLocaleString('en-US', { timeZone: validTimezone })).getTime();
          offsetMinutes = Math.round((targetTime - utcTime) / (1000 * 60));
        } catch (e) {
          console.warn(`Could not determine offset for timezone ${validTimezone}, using MST`);
          offsetMinutes = -420;
        }
      }
    } catch (e) {
      console.warn(`Error calculating timezone offset, using MST: ${e.message}`);
      offsetMinutes = -420;
    }
    
    const offsetHours = Math.floor(Math.abs(offsetMinutes) / 60);
    const offsetMins = Math.abs(offsetMinutes) % 60;
    const offsetSign = offsetMinutes < 0 ? '-' : '+';
    const offsetString = `${offsetSign}${offsetHours.toString().padStart(2, '0')}:${offsetMins.toString().padStart(2, '0')}`;
    
    // Calculate the date cutoff based on time range
    const daysBack = this.getTimeRangeDays(timeRange);
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - daysBack);
    const cutoffDateString = cutoffDate.toISOString().split('T')[0]; // YYYY-MM-DD format
    
    const query = `
      SELECT 
        CAST(strftime('%w', datetime(played_at, '${offsetString}')) AS INTEGER) as day_of_week,
        CAST(strftime('%H', datetime(played_at, '${offsetString}')) AS INTEGER) as hour_of_day,
        COUNT(*) as play_count
      FROM listening_history 
      WHERE user_id = ? AND DATE(played_at) >= ?
      GROUP BY day_of_week, hour_of_day
      ORDER BY day_of_week, hour_of_day
    `;
    
    this.db.all(query, [userId, cutoffDateString], (err, rows) => {
      if (err) {
        return callback(err);
      }
      
      // Convert to nested object for easier lookup: heatmapData[dayOfWeek][hour] = playCount
      // dayOfWeek: 0=Sunday, 1=Monday, ..., 6=Saturday
      // hour: 0-23
      const heatmapData = {};
      
      // Initialize the data structure
      for (let day = 0; day < 7; day++) {
        heatmapData[day] = {};
        for (let hour = 0; hour < 24; hour++) {
          heatmapData[day][hour] = 0;
        }
      }
      
      // Fill in the actual data
      rows.forEach(row => {
        heatmapData[row.day_of_week][row.hour_of_day] = row.play_count;
      });
      
      callback(null, heatmapData);
    });
  }

  // USER AUTHENTICATION METHODS

  // Create a new user account
  createUser(email, passwordHash, displayName, callback) {
    const stmt = this.db.prepare(`
      INSERT INTO users (email, password_hash, display_name)
      VALUES (?, ?, ?)
    `);

    stmt.run([email, passwordHash, displayName], function(err) {
      if (err) {
        return callback(err, null);
      }
      callback(null, { id: this.lastID, email, display_name: displayName });
    });

    stmt.finalize();
  }

  // Get user by email
  getUserByEmail(email, callback) {
    const query = `SELECT * FROM users WHERE email = ?`;
    this.db.get(query, [email], callback);
  }

  // Get user by ID
  getUserById(userId, callback) {
    const query = `SELECT id, email, display_name, avatar_url, created_at FROM users WHERE id = ?`;
    this.db.get(query, [userId], callback);
  }

  // Update user profile
  updateUser(userId, updates, callback) {
    const fields = [];
    const values = [];
    
    if (updates.display_name) {
      fields.push('display_name = ?');
      values.push(updates.display_name);
    }
    if (updates.avatar_url) {
      fields.push('avatar_url = ?');
      values.push(updates.avatar_url);
    }
    
    if (fields.length === 0) {
      return callback(null, { updated: false });
    }
    
    fields.push('updated_at = CURRENT_TIMESTAMP');
    values.push(userId);
    
    const query = `UPDATE users SET ${fields.join(', ')} WHERE id = ?`;
    this.db.run(query, values, function(err) {
      if (err) {
        return callback(err);
      }
      callback(null, { updated: this.changes > 0 });
    });
  }

  // OAUTH CREDENTIALS METHODS

  // Store or update OAuth credentials
  storeOAuthCredentials(userId, provider, providerUserId, accessToken, refreshToken, expiresAt, scope) {
    const stmt = this.db.prepare(`
      INSERT OR REPLACE INTO oauth_credentials 
      (user_id, provider, provider_user_id, access_token, refresh_token, expires_at, scope, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
    `);

    stmt.run([userId, provider, providerUserId, accessToken, refreshToken, expiresAt, scope], function(err) {
      if (err) {
        console.error(`Error storing ${provider} credentials:`, err.message);
      } else {
        console.log(`✅ Stored ${provider} credentials for user ${userId}`);
      }
    });

    stmt.finalize();
  }

  // Get OAuth credentials for a user and provider
  getOAuthCredentials(userId, provider, callback) {
    const query = `
      SELECT * FROM oauth_credentials 
      WHERE user_id = ? AND provider = ?
    `;
    
    this.db.get(query, [userId, provider], callback);
  }

  // Check if user has valid OAuth credentials
  hasValidOAuthCredentials(userId, provider, callback) {
    const query = `
      SELECT expires_at FROM oauth_credentials 
      WHERE user_id = ? AND provider = ? AND (expires_at IS NULL OR expires_at > ?)
    `;
    
    const now = Math.floor(Date.now() / 1000);
    this.db.get(query, [userId, provider, now], (err, row) => {
      if (err) {
        return callback(err, false);
      }
      callback(null, !!row);
    });
  }

  // LEGACY STRAVA METHODS (for backward compatibility during migration)

  // Store or update Strava tokens (legacy method)
  storeStravaTokens(userId, accessToken, refreshToken, expiresAt, athleteId) {
    // Convert to new OAuth credentials format
    this.storeOAuthCredentials(userId, 'strava', athleteId, accessToken, refreshToken, expiresAt, 'read,activity:read_all');
  }

  // Get Strava tokens for a user (legacy method)
  getStravaTokens(userId, callback) {
    this.getOAuthCredentials(userId, 'strava', (err, creds) => {
      if (err || !creds) {
        return callback(err, null);
      }
      
      // Convert to legacy format
      callback(null, {
        access_token: creds.access_token,
        refresh_token: creds.refresh_token,
        expires_at: creds.expires_at,
        athlete_id: creds.provider_user_id
      });
    });
  }

  // Check if user has valid Strava tokens (legacy method)
  hasValidStravaTokens(userId, callback) {
    this.hasValidOAuthCredentials(userId, 'strava', callback);
  }

  // Store Strava activities
  storeStravaActivities(userId, activities) {
    const stmt = this.db.prepare(`
      INSERT OR REPLACE INTO strava_activities 
      (id, user_id, name, type, distance, moving_time, elapsed_time, total_elevation_gain,
       start_date, start_date_local, timezone, start_latlng, end_latlng, average_speed, 
       max_speed, calories, device_name)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    let insertCount = 0;
    activities.forEach(activity => {
      const startLatlng = activity.start_latlng ? JSON.stringify(activity.start_latlng) : null;
      const endLatlng = activity.end_latlng ? JSON.stringify(activity.end_latlng) : null;
      
      stmt.run([
        activity.id,
        userId,
        activity.name,
        activity.type,
        activity.distance,
        activity.moving_time,
        activity.elapsed_time,
        activity.total_elevation_gain,
        activity.start_date,
        activity.start_date_local,
        activity.timezone,
        startLatlng,
        endLatlng,
        activity.average_speed,
        activity.max_speed,
        activity.calories,
        activity.device_name
      ], function(err) {
        if (err) {
          console.error('Error inserting Strava activity:', err.message);
        } else if (this.changes > 0) {
          insertCount++;
        }
      });
    });

    stmt.finalize(() => {
      if (insertCount > 0) {
        console.log(`🏃‍♂️ Stored ${insertCount} new Strava activities for user ${userId}`);
      } else {
        console.log(`✅ No new Strava activities to store for user ${userId} (${activities.length} activities checked)`);
      }
    });
  }

  // Get Strava stats for a user
  getStravaStats(userId, timeRange = null, callback) {
    let query = `
      SELECT 
        COUNT(*) as total_activities,
        SUM(distance) as total_distance,
        SUM(moving_time) as total_time,
        AVG(distance) as avg_distance,
        MAX(start_date_local) as last_activity,
        MIN(start_date_local) as first_activity
      FROM strava_activities 
      WHERE user_id = ?
    `;
    let params = [userId];

    if (timeRange) {
      const days = this.getStravaTimeRangeDays(timeRange);
      query += ` AND start_date_local >= datetime('now', '-${days} days')`;
    }

    this.db.get(query, params, callback);
  }

  // Get Strava heatmap data
  getStravaHeatmapData(userId, timezone = 'America/Denver', callback) {
    const validTimezone = timezone || 'America/Denver';
    let offsetMinutes = -420; // Default to MST (UTC-7)
    
    try {
      if (validTimezone === 'America/Denver' || validTimezone === 'MST' || validTimezone === 'MDT') {
        const now = new Date();
        const year = now.getFullYear();
        const dstStart = new Date(year, 2, 14 - new Date(year, 2, 14).getDay());
        const dstEnd = new Date(year, 10, 7 - new Date(year, 10, 7).getDay());
        const isDST = now >= dstStart && now < dstEnd;
        offsetMinutes = isDST ? -360 : -420;
      }
    } catch (e) {
      console.warn(`Error calculating timezone offset, using MST: ${e.message}`);
      offsetMinutes = -420;
    }
    
    const offsetHours = Math.floor(Math.abs(offsetMinutes) / 60);
    const offsetMins = Math.abs(offsetMinutes) % 60;
    const offsetSign = offsetMinutes < 0 ? '-' : '+';
    const offsetString = `${offsetSign}${offsetHours.toString().padStart(2, '0')}:${offsetMins.toString().padStart(2, '0')}`;
    
    const query = `
      SELECT 
        DATE(datetime(start_date_local, '${offsetString}')) as date,
        type,
        distance,
        moving_time,
        start_date_local
      FROM strava_activities 
      WHERE user_id = ?
      ORDER BY start_date_local
    `;
    
    this.db.all(query, [userId], (err, rows) => {
      if (err) {
        return callback(err);
      }
      
      // Convert to object for easier lookup
      const heatmapData = {};
      rows.forEach(row => {
        const date = row.date;
        if (!heatmapData[date]) {
          heatmapData[date] = {
            count: 0,
            activities: []
          };
        }
        
        heatmapData[date].count++;
        heatmapData[date].activities.push({
          type: row.type,
          distance: parseFloat(row.distance) || 0,
          moving_time: parseInt(row.moving_time) || 0,
          start_date_local: row.start_date_local
        });
      });
      
      callback(null, heatmapData);
    });
  }

  getStravaTimeRangeDays(timeRange) {
    switch (timeRange) {
      case 'short_term': return 28; // ~4 weeks
      case 'medium_term': return 180; // ~6 months
      case 'long_term': return 365; // 1 year
      case 'all_time': return 365 * 10; // 10 years (effectively all time)
      default: return 180;
    }
  }

  close() {
    if (this.db) {
      this.db.close((err) => {
        if (err) {
          console.error('Error closing database:', err.message);
        } else {
          console.log('Database connection closed');
        }
      });
    }
  }
}

module.exports = new Database(); 