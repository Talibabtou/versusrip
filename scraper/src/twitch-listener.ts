import WebSocket from 'ws';

import { ApiClient } from './api-client';
import { Fighter, GamePhase, Match, PhaseMessage } from './types';

export class TwitchListener {
  private ws: WebSocket | null = null;
  private apiClient: ApiClient;
  private currentMatch: Match | null = null;
  private currentRedFighter: Fighter | null = null;
  private currentBlueFighter: Fighter | null = null;
  private currentPhase: GamePhase = 'waiting';
  private reconnectAttempts = 0;
  private maxReconnectAttempts = parseInt(process.env.MAX_RETRIES || '5');
  private matchStartTime: Date | null = null;

  constructor() {
    this.apiClient = new ApiClient();
  }

  async start(): Promise<void> {
    console.log('🎮 Starting Versus Scraper...');

    await this.connect();
  }

  async stop(): Promise<void> {
    if (this.ws) {
      this.ws.close();
    }
  }

  private async connect(): Promise<void> {
    try {
      this.ws = new WebSocket('wss://irc-ws.chat.twitch.tv:443');

      this.ws.on('open', () => {
        console.log('✅ Connected to Twitch IRC');
        this.authenticate();
        this.reconnectAttempts = 0;
      });

      this.ws.on('message', (data) => {
        this.handleMessage(data.toString());
      });

      this.ws.on('close', () => {
        console.log('❌ Twitch connection closed');
        this.scheduleReconnect();
      });

      this.ws.on('error', (error) => {
        console.error('🔥 Twitch WebSocket error:', error);
        console.log('🔄 Will attempt to reconnect...');
        // Ne pas crash, laisser le système de reconnexion gérer
      });

      // Ping interval to keep connection alive
      setInterval(
        () => {
          if (this.ws?.readyState === WebSocket.OPEN) {
            this.ws.send('PING :tmi.twitch.tv');
          }
        },
        parseInt(process.env.PING_INTERVAL || '30000'),
      );
    } catch (error) {
      console.error('🔥 Failed to connect:', error);
      this.scheduleReconnect();
    }
  }

  private authenticate(): void {
    const nick = 'justinfan12345';
    const channel = process.env.TWITCH_CHANNEL || 'saltybet';

    this.ws?.send(`NICK ${nick}`);
    this.ws?.send('CAP REQ :twitch.tv/tags twitch.tv/commands');
    this.ws?.send(`JOIN #${channel}`);

    console.log(`📺 Joined #${channel}`);
  }

  private async handleMessage(message: string): Promise<void> {
    if (message.startsWith('PING')) {
      this.ws?.send('PONG :tmi.twitch.tv');
      return;
    }

    if (!message.includes('PRIVMSG')) return;

    const userIdMatch = message.match(/user-id=(\d+)/);
    const roomIdMatch = message.match(/room-id=(\d+)/);
    const messageMatch = message.match(/PRIVMSG #\S+ :(.*)/);

    if (!userIdMatch || !roomIdMatch || !messageMatch) return;

    const userId = userIdMatch[1];
    const roomId = roomIdMatch[1];
    const text = messageMatch[1];

    // Only process messages from target user and room
    if (
      userId !== process.env.TARGET_USER_ID ||
      roomId !== process.env.TARGET_ROOM_ID
    ) {
      return;
    }

    console.log(`🎯 Target message: ${text}`);
    await this.processPhase(text);
  }

  private async processPhase(text: string): Promise<void> {
    try {
      if (text.includes('Bets are OPEN')) {
        await this.handleBetsOpen(text);
      } else if (text.includes('Bets are locked')) {
        await this.handleBetsLocked();
      } else if (text.includes('wins!')) {
        await this.handleMatchEnd(text);
      }
    } catch (error) {
      console.error('🔥 Error processing phase:', error);
    }
  }

  private async handleBetsOpen(text: string): Promise<void> {
    console.log('🟢 Bets are OPEN!');
    console.log(`📝 Full message: ${text}`);
    this.currentPhase = 'betting';

    // Extract fighter names: "Bets are OPEN for Fighter1 vs Fighter2!"
    const fighterMatch = text.match(/for (.*?) vs (.*?)!/);
    if (!fighterMatch) {
      console.log('❌ Could not extract fighter names from:', text);
      return;
    }

    const redName = fighterMatch[1].trim();
    const blueName = fighterMatch[2].trim();

    console.log(`🥊 Red Fighter: ${redName}`);
    console.log(`🥊 Blue Fighter: ${blueName}`);

    // 1. Gérer fighters et match via API (DB) EN PREMIER
    const result = await this.apiClient.handleBetsOpen(redName, blueName);

    if (result) {
      this.currentRedFighter = result.redFighter;
      this.currentBlueFighter = result.blueFighter;
      this.currentMatch = result.match;
      console.log(`✅ Match initialized: ${this.currentMatch.id}`);

      // 2. Envoyer la phase au backend APRÈS avoir créé le match
      await this.sendPhaseUpdate(text, redName, blueName);
    } else {
      console.log('❌ Failed to initialize match');
      return;
    }
  }

  private async handleBetsLocked(): Promise<void> {
    console.log('🔒 Bets are LOCKED!');
    this.currentPhase = 'locked';
    this.matchStartTime = new Date(); // Track fight start time

    // Envoyer phase update au backend
    await this.sendPhaseUpdate('Bets are locked');
  }

  private async handleMatchEnd(text: string): Promise<void> {
    console.log('🏁 Match ended!');
    console.log(`📝 Full message: ${text}`);
    this.currentPhase = 'finished';

    // Vérifier qu'on a les données du match
    if (
      !this.currentMatch ||
      !this.currentRedFighter ||
      !this.currentBlueFighter
    ) {
      console.log('❌ No current match data available');
      return;
    }

    // Extract winner name
    const winnerName = text.split('wins!')[0].trim();
    console.log(`🏆 Winner: ${winnerName}`);

    // 1. Envoyer la phase immédiatement au backend (inclut winner)
    await this.sendPhaseUpdate(text, undefined, undefined, winnerName);

    // 2. Gérer la fin du match via API (DB)
    await this.apiClient.handleMatchEnd(
      this.currentRedFighter,
      this.currentBlueFighter,
      this.currentMatch,
      winnerName,
    );

    // Reset pour le prochain match
    this.currentMatch = null;
    this.currentRedFighter = null;
    this.currentBlueFighter = null;
    this.currentPhase = 'waiting';
    this.matchStartTime = null;
  }

  private async sendPhaseUpdate(
    text: string,
    redFighter?: string,
    blueFighter?: string,
    winnerName?: string,
  ): Promise<void> {
    console.log(`📡 Sending phase update: ${text}`);
    if (winnerName) {
      console.log(`🏆 Including winner: ${winnerName}`);
    }

    const message: PhaseMessage = {
      type: 'phase',
      text,
      redFighter,
      blueFighter,
      match_id: this.currentMatch?.id,
      total_red: 0,
      total_blue: 0,
      winnerName,
    };

    // Send to backend via HTTP with error handling
    try {
      await this.apiClient.sendPhaseUpdate(message);
    } catch (error) {
      console.error('🔥 Failed to send phase update, but continuing...', error);
      // Continue execution - don't crash the scraper
    }
  }

  private scheduleReconnect(): void {
    if (this.reconnectAttempts >= this.maxReconnectAttempts) {
      console.error(
        '🔥 Max reconnection attempts reached, resetting counter and continuing...',
      );
      this.reconnectAttempts = 0; // Reset counter au lieu de crash
    }

    this.reconnectAttempts++;
    const delay = parseInt(process.env.RECONNECT_DELAY || '5000');

    console.log(
      `🔄 Reconnecting in ${delay}ms (attempt ${this.reconnectAttempts}/${this.maxReconnectAttempts})`,
    );

    setTimeout(() => {
      this.connect();
    }, delay);
  }
}
