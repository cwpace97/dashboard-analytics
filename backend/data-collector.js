const axios = require('axios');
const cron = require('node-cron');
const database = require('./database');
require('dotenv').config();

// This is a standalone data collection service that runs independently
// It fetches data from the database for active sessions and collects listening history

console.log('🚀 Music Analytics Data Collector starting...');
console.log('⏰ This service will collect listening data every hour');

// Function to get active sessions from database
// In a production setup, you'd want to store session tokens in the database
// For now, we'll create a simple mechanism to get active users

async function getActiveUsersFromDatabase() {
  return new Promise((resolve, reject) => {
    // Get users who have been active in the last 7 days
    const query = `
      SELECT DISTINCT user_id 
      FROM listening_history 
      WHERE played_at > datetime('now', '-7 days')
      ORDER BY played_at DESC
    `;
    
    database.db.all(query, [], (err, rows) => {
      if (err) {
        reject(err);
      } else {
        resolve(rows.map(row => row.user_id));
      }
    });
  });
}

// Since we can't access user tokens from this separate process,
// we'll create a simple HTTP client to call our main server's collection endpoint
async function triggerDataCollection() {
  try {
    console.log('🔄 Triggering data collection on main server...');
    
    // Use environment variable for backend URL (Docker container name)
    const backendUrl = process.env.BACKEND_URL || 'http://localhost:5000';
    
    // Call the main server's auto-collection function
    const response = await axios.post(`${backendUrl}/api/trigger-auto-collection`, {
      source: 'data-collector-service'
    }).catch(err => {
      // If the main server isn't running or doesn't have this endpoint,
      // that's okay - the main server handles its own scheduling too
      console.log('ℹ️  Main server auto-collection endpoint not available (this is normal)');
      return null;
    });
    
    if (response) {
      console.log('✅ Successfully triggered data collection');
    }
    
    // Get stats about our database
    const activeUsers = await getActiveUsersFromDatabase();
    console.log(`📊 Database stats: ${activeUsers.length} active users in the last 7 days`);
    
    // Get total track count
    const totalTracks = await new Promise((resolve) => {
      database.db.get('SELECT COUNT(*) as count FROM listening_history', [], (err, row) => {
        resolve(err ? 0 : row.count);
      });
    });
    
    console.log(`🎵 Total tracks in database: ${totalTracks}`);
    
  } catch (error) {
    console.error('❌ Error during data collection:', error.message);
  }
}

// Set up hourly data collection
console.log('⏰ Setting up hourly data collection schedule...');

// Run every hour at the top of the hour
cron.schedule('0 0 * * * *', () => {
  const now = new Date();
  const hour = now.getHours();
  console.log(`\n🕐 ${hour}:00 - Running scheduled data collection...`);
  triggerDataCollection();
}, {
  timezone: "UTC"
});

// Run once on startup after a short delay
setTimeout(() => {
  console.log('\n🚀 Running initial data collection...');
  triggerDataCollection();
}, 5000);

// Keep the process alive
console.log('✅ Data Collector service is running...');
console.log('📅 Schedule: Every hour at :00 minutes');
console.log('🔄 This service will monitor and collect music listening data');
console.log('⏹️  Press Ctrl+C to stop\n');

// Graceful shutdown
process.on('SIGINT', () => {
  console.log('\n🛑 Data Collector service shutting down...');
  process.exit(0);
});

process.on('SIGTERM', () => {
  console.log('\n🛑 Data Collector service shutting down...');
  process.exit(0);
}); 