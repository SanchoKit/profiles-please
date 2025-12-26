require('dotenv').config();
const express = require('express');
const session = require('express-session');
const passport = require('passport');
const SteamStrategy = require('passport-steam').Strategy;
const axios = require('axios');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

if (!process.env.STEAM_API_KEY || process.env.STEAM_API_KEY === 'YOUR_STEAM_API_KEY_HERE') {
  console.error("!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!");
  console.error("ERROR: STEAM_API_KEY is missing or invalid in .env file.");
  console.error("Please open the .env file and paste your Steam Web API Key.");
  console.error("Get one here: https://steamcommunity.com/dev/apikey");
  console.error("!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!");
}

// Passport Setup
passport.serializeUser((user, done) => {
  console.log("Serializing user:", user.displayName);
  done(null, user);
});

passport.deserializeUser((obj, done) => {
  console.log("Deserializing user:", obj.displayName);
  done(null, obj);
});

passport.use(new SteamStrategy({
    returnURL: `http://localhost:${PORT}/auth/steam/return`,
    realm: `http://localhost:${PORT}/`,
    apiKey: process.env.STEAM_API_KEY
  },
  (identifier, profile, done) => {
    console.log("Steam authentication successful for user:", profile.displayName);
    process.nextTick(() => {
      profile.identifier = identifier;
      return done(null, profile);
    });
  }
));

app.use(session({
    secret: 'papers_please_secret_key_123',
    resave: true, // Changed to true to ensure session is saved
    saveUninitialized: true, // Changed to true to ensure session is created
    cookie: {
        secure: false, // Set to true if using HTTPS
        maxAge: 24 * 60 * 60 * 1000 // 24 hours
    }
}));

app.use(passport.initialize());
app.use(passport.session());

// Static files
app.use(express.static(path.join(__dirname, 'public')));
// Serve assets from the parent directory's assets folder if they exist there, 
// but for this setup we will assume user moves them to public/assets or we serve them from specific path
// Let's try to serve the parent assets folder as well to make it work out of the box if possible
app.use('/assets', express.static(path.join(__dirname, '../PC _ Computer - Papers, Please - Miscellaneous - General Sprites/assets')));


// Routes
app.get('/auth/steam',
  passport.authenticate('steam', { failureRedirect: '/' }),
  (req, res) => {
    res.redirect('/');
  });

app.get('/auth/steam/return',
  (req, res, next) => {
    console.log("Received return callback from Steam...");
    next();
  },
  passport.authenticate('steam', { failureRedirect: '/' }),
  (req, res) => {
    console.log("Authentication complete. Redirecting to home.");
    res.redirect('/');
  });

app.get('/logout', (req, res) => {
  req.logout((err) => {
    if (err) { return next(err); }
    res.redirect('/');
  });
});

app.get('/api/user', (req, res) => {
  console.log("API/User called. Session ID:", req.sessionID);
  console.log("User in session:", req.user ? req.user.displayName : "NONE");
  res.json(req.user || null);
});

app.get('/api/friends', async (req, res) => {
  if (!req.user) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  try {
    const steamId = req.user.id;
    const apiKey = process.env.STEAM_API_KEY;

    console.log(`Fetching friends for SteamID: ${steamId}`);
    console.log(`Using API Key: ${apiKey ? apiKey.substring(0, 5) + '...' : 'UNDEFINED'}`);

    // 1. Get Friend List
    const friendListUrl = `http://api.steampowered.com/ISteamUser/GetFriendList/v0001/?key=${apiKey}&steamid=${steamId}&relationship=friend`;
    console.log(`Fetching friends...`);
    
    const friendsResponse = await axios.get(friendListUrl);
    
    if (!friendsResponse.data.friendslist) {
        console.log("No friendslist found in response");
        return res.json([]);
    }

    const friends = friendsResponse.data.friendslist.friends;
    console.log(`Found ${friends.length} friends.`);
    const friendIds = friends.map(f => f.steamid).join(',');

    // 2. Get Player Summaries (for names and avatars)
    const summariesResponse = await axios.get(`http://api.steampowered.com/ISteamUser/GetPlayerSummaries/v0002/?key=${apiKey}&steamids=${friendIds}`);
    
    const players = summariesResponse.data.response.players;
    console.log(`Fetched summaries for ${players.length} players.`);
    
    res.json(players);

  } catch (error) {
    console.error('Steam API Error Details:', error.response ? error.response.data : error.message);
    console.error('Steam API Status:', error.response ? error.response.status : 'Unknown');
    
    if (error.response && error.response.status === 401) {
        console.error("CRITICAL: The Steam API Key is invalid or unauthorized.");
        console.error("1. Check if your Steam Profile is set to PUBLIC.");
        console.error("2. Check if the API Key belongs to the user you logged in with.");
    }
    
    res.status(500).json({ error: 'Failed to fetch friends', details: error.message });
  }
});

app.get('/api/player/:steamid', async (req, res) => {
    if (!req.user) {
        return res.status(401).json({ error: 'Not authenticated' });
    }

    const targetId = req.params.steamid;
    const apiKey = process.env.STEAM_API_KEY;

    try {
        // 1. Get Steam Level
        const levelUrl = `http://api.steampowered.com/IPlayerService/GetSteamLevel/v1/?key=${apiKey}&steamid=${targetId}`;
        const levelResponse = await axios.get(levelUrl);
        const level = levelResponse.data.response.player_level || 0;

        // 2. Get Player Summary (for Status)
        const summaryUrl = `http://api.steampowered.com/ISteamUser/GetPlayerSummaries/v0002/?key=${apiKey}&steamids=${targetId}`;
        const summaryResponse = await axios.get(summaryUrl);
        const players = summaryResponse.data.response.players;
        
        let status = 'Offline';
        if (players && players.length > 0) {
            // personastate: 0 - Offline, 1 - Online, 2 - Busy, 3 - Away, 4 - Snooze, 5 - Looking to Trade, 6 - Looking to Play
            const state = players[0].personastate;
            status = (state === 0) ? 'Offline' : 'Online';
        }

        res.json({ level, status });

    } catch (error) {
        console.error("Error fetching player details:", error.message);
        // Fallback
        res.json({ level: 0, status: 'Offline' });
    }
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
