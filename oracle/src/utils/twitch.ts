import WebSocket from 'ws';

/**
 * Listens to Twitch chat messages and filters for match phase announcements
 */
export class TwitchListener {
  private ws: WebSocket | null = null;
  private reconnectAttempts = 0;

  /**
   * Creates a new Twitch listener
   * @param url - WebSocket URL for Twitch IRC
   * @param channel - Twitch channel to join
   * @param targetUserId - User ID to filter messages from
   * @param targetRoomId - Room ID to filter messages from
   * @param onMessage - Callback for filtered messages
   */
  constructor(
    private url: string,
    private channel: string,
    private targetUserId: string,
    private targetRoomId: string,
    private onMessage: (text: string) => Promise<void> | void,
  ) {}

  /**
   * Starts the Twitch listener and connects to chat
   */
  async start(): Promise<void> {
    await this.connect();
  }

  /**
   * Stops the listener and closes connection
   */
  stop(): void {
    this.ws?.close();
  }

  private async connect(): Promise<void> {
    this.ws = new WebSocket(this.url);

    this.ws.on('open', () => {
      this.authenticate();
      this.reconnectAttempts = 0;
      setInterval(() => {
        if (this.ws?.readyState === WebSocket.OPEN)
          this.ws.send('PING :tmi.twitch.tv');
      }, 30000);
    });

    this.ws.on('message', (data) => this.handleMessage(data.toString()));
    this.ws.on('close', () => this.scheduleReconnect());
    this.ws.on('error', () => this.scheduleReconnect());
  }

  private authenticate(): void {
    const nick = 'justinfan12345';
    this.ws?.send(`NICK ${nick}`);
    this.ws?.send('CAP REQ :twitch.tv/tags twitch.tv/commands');
    this.ws?.send(`JOIN #${this.channel}`);
  }

  private async handleMessage(msg: string): Promise<void> {
    if (msg.startsWith('PING')) {
      this.ws?.send('PONG :tmi.twitch.tv');
      return;
    }
    if (!msg.includes('PRIVMSG')) return;
    const userIdMatch = msg.match(/user-id=(\d+)/);
    const roomIdMatch = msg.match(/room-id=(\d+)/);
    const messageMatch = msg.match(/PRIVMSG #\S+ :(.*)/);
    if (!userIdMatch || !roomIdMatch || !messageMatch) return;
    const userId = userIdMatch[1];
    const roomId = roomIdMatch[1];
    const text = messageMatch[1];
    if (userId !== this.targetUserId || roomId !== this.targetRoomId) return;
    await this.onMessage(text);
  }

  private scheduleReconnect() {
    this.reconnectAttempts++;
    const delay = 1000;
    setTimeout(() => this.connect(), delay);
  }
}
