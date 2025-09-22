# Scraper Service

A lightweight Twitch chat monitor that detects SaltyBet game phases and sends updates to the backend API.

## What it does

- **Monitors Twitch chat** for SaltyBet game phase changes
- **Detects betting phases**: "Bets are OPEN", "Bets are locked", match results
- **Extracts fighter names** and creates database records
- **Sends real-time updates** to the backend API for distribution to clients

## How it works

```
Twitch IRC → Phase Detection → Backend API → Frontend Updates
```

1. Connects to Twitch IRC WebSocket
2. Filters messages from SaltyBet bot
3. Detects game phases using pattern matching
4. Creates/updates fighters and matches via backend API
5. Broadcasts phase changes to all connected clients

## Environment Variables

```bash
# Backend API
BACKEND_API_URL=https://your-backend.railway.app/api
SCRAPER_API_KEY=your_scraper_api_key

# Twitch Configuration
TWITCH_CHANNEL=saltybet
TARGET_USER_ID=55853880
TARGET_ROOM_ID=43201452

# Optional Settings
MAX_RETRIES=5
RECONNECT_DELAY=5000
PING_INTERVAL=30000
```

## Development

```bash
# Install dependencies
npm install

# Start development server
npm run dev

# Build for production
npm run build

# Start production server
npm start
```

## Production Deployment

Currently deployed on **Railway** and running in production.

The service automatically:

- Reconnects to Twitch on connection loss
- Handles API failures gracefully
- Maintains connection with periodic pings
- Processes all game phases reliably

## Key Features

- **Automatic reconnection** with exponential backoff
- **Real-time monitoring** of Twitch IRC
- **Pattern matching** for phase detection
- **Database integration** via backend API
- **Error recovery** and logging
- **Production ready** with robust error handling

## Architecture

The scraper consists of three main components:

- **TwitchListener**: Manages WebSocket connection to Twitch IRC
- **ApiClient**: Handles all backend API communication
- **Types**: TypeScript interfaces for data structures

No complex setup required - just set environment variables and run.
