import { BackendConfig, MatchResultBet } from '@/types';

export interface SendEventResponse {
  success: boolean;
  error?: string;
  status?: number;
  type?: string;
  data?: unknown;
}

export class OracleClient {
  private config: BackendConfig;

  constructor(config: BackendConfig) {
    this.config = config;
  }

  /**
   * Sends an event to the backend
   * @param type - The type of event
   * @param invalidMatch - Whether the match was invalid
   * @param data - The data to send
   * @returns The result of the event
   */
  async sendEvent(
    type: string,
    invalidMatch: boolean,
    data: unknown,
  ): Promise<SendEventResponse> {
    try {
      const response = await fetch(
        `${this.config.baseUrl}/internal/oracle/events`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${this.config.internalToken}`,
          },
          body: JSON.stringify({
            type,
            invalidMatch,
            data,
            timestamp: Date.now(),
          }),
        },
      );

      if (response.ok) {
        const result = await response.json();
        return result;
      } else {
        return {
          success: false,
          error: `Error ${response.status}: ${response.statusText}`,
          status: response.status,
        };
      }
    } catch (error) {
      return {
        success: false,
        error: `Connection error: ${error}`,
        type: 'connection_error',
      };
    }
  }

  /**
   * Sends match results to the backend (refund or payout)
   * @param type - 'refund' for invalid match/refund, 'payout' for valid match
   * @param invalidMatch - true if the match is invalid
   * @param bets - Array of bets with their results
   * @returns Response from backend
   */
  async sendMatchResults(
    type: 'refund' | 'payout',
    invalidMatch: boolean,
    bets: MatchResultBet[],
  ): Promise<SendEventResponse> {
    const data = {
      type,
      invalidMatch,
      bets,
      timestamp: Date.now(),
    };

    return this.sendEvent(type, invalidMatch, data);
  }

  /**
   * Tests the connection to the backend
   * @returns Connection test result
   */
  async testConnection(): Promise<SendEventResponse> {
    try {
      const response = await fetch(
        `${this.config.baseUrl}/internal/oracle/status`,
        {
          headers: {
            Authorization: `Bearer ${this.config.internalToken}`,
          },
        },
      );
      if (response.ok) {
        const result = await response.json();
        return { success: true, data: result };
      } else {
        return {
          success: false,
          error: `Connection failed: ${response.status}`,
          status: response.status,
        };
      }
    } catch (error) {
      return {
        success: false,
        error: `Connection error: ${error}`,
        type: 'connection_error',
      };
    }
  }
}
