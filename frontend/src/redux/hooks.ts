import { useEffect, useRef } from 'react';
import { useDispatch } from 'react-redux';

import { useAutoFetchRateLimit } from '../hooks/useRateLimit';
import { logger } from '../lib/logger';
import { addChatMessage } from './slices/chatSlice';
import { setConnectionStatus } from './slices/connectionSlice';
import {
  resetGlobalStats,
  updateGlobalStats,
  updateJackpotBalance,
} from './slices/globalStatsSlice';
import { setPhase, updateMatch, updateMatchVolumes } from './slices/matchSlice';
import { setConnectedUsers } from './slices/usersSlice';
import type { SSEEvent } from './types';

// Custom hook for SSE connection that dispatches Redux actions
export const useSSE = () => {
  const dispatch = useDispatch();
  const eventSourceRef = useRef<EventSource | null>(null);
  const reconnectTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const currentMatchIdRef = useRef<string | null>(null);
  const jackpotFallbackFetchedRef = useRef<boolean>(false);

  // Rate limiting for automatic requests
  const { isAllowed: isAutoFetchAllowed } = useAutoFetchRateLimit();
  const isAutoFetchAllowedRef = useRef(isAutoFetchAllowed);

  // Keep ref updated but don't cause re-renders
  useEffect(() => {
    isAutoFetchAllowedRef.current = isAutoFetchAllowed;
  }, [isAutoFetchAllowed]);

  useEffect(() => {
    const fetchJackpotBalanceFallback = async () => {
      // Only fetch once, and only if rate limiting allows
      if (
        jackpotFallbackFetchedRef.current ||
        !isAutoFetchAllowedRef.current()
      ) {
        return;
      }

      try {
        const response = await fetch(
          `${
            process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:3001'
          }/api/stats`,
        );
        if (!response.ok) {
          return;
        }

        const data = await response.json();
        if (data.success && data.data?.jackpotBalance !== undefined) {
          dispatch(
            updateJackpotBalance({
              balance: data.data.jackpotBalance,
              timestamp: data.timestamp || new Date().toISOString(),
            }),
          );
          jackpotFallbackFetchedRef.current = true;
        }
      } catch (error) {
        logger.error('Failed to fetch jackpot balance fallback', error, {
          component: 'useSSE',
          action: 'fetchJackpotBalanceFallback',
        });
      }
    };

    // Fetch initial state on component mount
    const fetchInitialState = async () => {
      // 🔒 Check rate limiting before making the request
      if (!isAutoFetchAllowedRef.current()) {
        return;
      }

      try {
        const response = await fetch(
          `${
            process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:3001'
          }/api/state`,
        );
        const state = await response.json();

        // Update Redux with initial state
        dispatch(setPhase(state.phase));
        if (state.match) {
          dispatch(updateMatch(state.match));
          // Initialize the ref with the initial matchId
          currentMatchIdRef.current = state.match.id;
        }
      } catch (error) {
        logger.error('Failed to fetch initial state', error, {
          component: 'useSSE',
          action: 'fetchInitialState',
        });
      }
    };

    const connectSSE = () => {
      try {
        // Close existing connection if any
        if (eventSourceRef.current) {
          eventSourceRef.current.close();
          eventSourceRef.current = null;
        }

        // Create new SSE connection
        const eventSource = new EventSource(
          `${
            process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:3001'
          }/api/events`,
        );
        eventSourceRef.current = eventSource;

        // Connection opened
        eventSource.onopen = () => {
          dispatch(setConnectionStatus({ isConnected: true }));
        };

        // Message received
        eventSource.onmessage = (event) => {
          try {
            const data: SSEEvent = JSON.parse(event.data);

            if (data.type === 'connection_established') {
              // Update current phase immediately on connection
              if (data.data.currentPhase) {
                dispatch(setPhase(data.data.currentPhase));
              }

              // Update current match immediately on connection
              if (data.data.currentMatch) {
                dispatch(updateMatch(data.data.currentMatch));
                currentMatchIdRef.current = data.data.currentMatch.id;
              }

              // Update global stats if received on connection
              if (data.data.globalStats) {
                dispatch(updateGlobalStats(data.data.globalStats));
              }
            } else if (data.type === 'phase_update') {
              // Update game phase
              dispatch(setPhase(data.data.phase));

              // Update match information ONLY if it's a new match (different matchId)
              // This prevents unnecessary resets of userBets at each phase change
              if (data.data.matchId) {
                // Compare with previous matchId to detect new matches
                // If currentMatchIdRef.current is null (first load), don't consider it as a new match
                const isNewMatch =
                  currentMatchIdRef.current !== null &&
                  currentMatchIdRef.current !== data.data.matchId;

                if (isNewMatch) {
                  currentMatchIdRef.current = data.data.matchId;
                  dispatch(
                    updateMatch({
                      id: data.data.matchId,
                      redFighter: data.data.redFighter,
                      blueFighter: data.data.blueFighter,
                      matchType: data.data.matchType,
                      tier: data.data.tier,
                      winnerName: data.data.winnerName,
                    }),
                  );

                  // Reset global stats for new match
                  dispatch(resetGlobalStats());
                } else if (currentMatchIdRef.current === null) {
                  // First load, just update the ref without dispatching updateMatch
                  currentMatchIdRef.current = data.data.matchId;
                } else {
                  dispatch(
                    updateMatch({
                      id: data.data.matchId,
                      redFighter: data.data.redFighter,
                      blueFighter: data.data.blueFighter,
                      matchType: data.data.matchType,
                      tier: data.data.tier,
                      winnerName: data.data.winnerName,
                    }),
                  );
                }
              }

              // Update global stats if received via SSE
              if (data.data.globalStats) {
                dispatch(updateGlobalStats(data.data.globalStats));
              }

              // Update connected users count if provided
              if (data.data.connectedUsers !== undefined) {
                dispatch(setConnectedUsers(data.data.connectedUsers));
              }

              // Match history is now handled by useStats hook via API
              // No need to manually track winners in Redux
            } else if (data.type === 'volume_update') {
              // Real-time volume update

              dispatch(
                updateMatchVolumes({
                  volRed: data.data.volRed,
                  volBlue: data.data.volBlue,
                  nbBet: data.data.nbBet,
                }),
              );
            } else if (data.type === 'jackpot_balance_update') {
              // Real-time jackpot balance update
              dispatch(
                updateJackpotBalance({
                  balance: data.data.jackpotBalance,
                  timestamp: data.data.timestamp,
                }),
              );
            } else if (data.type === 'user_count_update') {
              // Update connected users count
              if (data.data.connectedUsers !== undefined) {
                dispatch(setConnectedUsers(data.data.connectedUsers));
              }
            } else if (data.type === 'chat_message') {
              // Chat live message
              dispatch(addChatMessage(data.data));
            }
          } catch (error) {
            logger.error('Error parsing SSE message', error, {
              component: 'useSSE',
              action: 'onmessage',
            });
          }
        };

        // Connection error
        eventSource.onerror = (error) => {
          logger.error('SSE connection error', error, {
            component: 'useSSE',
            action: 'onerror',
          });
          dispatch(
            setConnectionStatus({
              isConnected: false,
              error: 'Connection failed',
            }),
          );

          // Fetch jackpot balance if SSE connection fails
          fetchJackpotBalanceFallback();

          // Schedule reconnection
          scheduleReconnect();
        };
      } catch (error) {
        logger.error('Failed to create SSE connection', error, {
          component: 'useSSE',
          action: 'connectSSE',
        });
        dispatch(
          setConnectionStatus({
            isConnected: false,
            error: 'Failed to connect',
          }),
        );

        // Fetch jackpot balance if SSE connection fails
        fetchJackpotBalanceFallback();

        // Schedule reconnection
        scheduleReconnect();
      }
    };

    const scheduleReconnect = () => {
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
      }

      reconnectTimeoutRef.current = setTimeout(() => {
        connectSSE();
      }, 5000); // 5 seconds delay
    };

    // Fetch initial state then connect SSE
    fetchInitialState().then(() => {
      connectSSE();

      // If SSE doesn't connect within 3 seconds, fetch jackpot balance
      setTimeout(() => {
        fetchJackpotBalanceFallback();
      }, 3000);
    });

    // Cleanup on unmount
    return () => {
      if (eventSourceRef.current) {
        eventSourceRef.current.close();
        eventSourceRef.current = null;
      }
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
        reconnectTimeoutRef.current = null;
      }
    };
  }, [dispatch]);

  // Return connection status for components
  return {
    isConnected: false,
  };
};

export * from './hooks/specialized';
