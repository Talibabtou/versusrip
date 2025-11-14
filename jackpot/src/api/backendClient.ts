import { JackpotResult } from '@/types';

export interface BackendConfig {
  url: string;
  token: string;
}

export class BackendClient {
  private config: BackendConfig;

  constructor(config: BackendConfig) {
    this.config = config;
  }

  /**
   * Send jackpot result to backend
   */
  async sendJackpotResult(result: JackpotResult): Promise<void> {
    try {
      const response = await fetch(
        `${this.config.url}/api/internal/jackpot/result`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${this.config.token}`,
          },
          body: JSON.stringify(result),
        },
      );

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(
          `Backend responded with ${response.status}: ${errorText}`,
        );
      }

      console.log('✅ Jackpot result sent to backend successfully');
    } catch (error) {
      console.error('❌ Failed to send jackpot result to backend:', error);
      throw error;
    }
  }
}

