import { useCallback, useEffect, useRef } from 'react';
import { useDispatch, useSelector } from 'react-redux';

import { logger } from '@/lib/logger';
import { AppDispatch, RootState } from '@/redux';
import { useUserStats } from '@/redux/hooks/specialized';
import {
  clearResolution,
  MatchResolutionResult,
  setUserMatchResolution,
} from '@/redux/slices/matchResolutionSlice';

import { useSimpleNotifications } from './useSimpleNotifications';

// Interface for match resolution events
interface MatchResolutionEvent {
  type: 'match_resolution';
  data: {
    matchId: string;
    refunds?: Array<{
      betId: string;
      userId: string;
      userWallet: string;
      amount: number;
      team: 'red' | 'blue';
      payout: number;
      transactionHash: string;
    }>;
    payouts?: Array<{
      betId: string;
      userId: string;
      userWallet: string;
      amount: number;
      team: 'red' | 'blue';
      payout: number;
      transactionHash: string;
      referrerRoyalty?: number;
    }>;
    timestamp: string;
  };
}

// Interface for jackpot events
interface JackpotEvent {
  type: 'jackpot_won';
  data: {
    matchId: string;
    jackpotNumber: number;
    jackpotAmount: number;
    winnerCount: number;
    winners: Array<{
      wallet: string;
      amount: number;
      txOut: string;
    }>;
    timestamp: string;
  };
}

/**
 * SSE hook to listen for match resolution events (refund/payout)
 * Automatically filters results for the connected user
 */
export const useMatchResolution = () => {
  const dispatch = useDispatch<AppDispatch>();
  const eventSourceRef = useRef<EventSource | null>(null);

  // Get necessary data from Redux
  const userStats = useUserStats();
  const matchResolution = useSelector(
    (state: RootState) => state.matchResolution,
  );

  // Notifications for resolutions
  const { notifyPayoutReceived, notifyRefundReceived, notifyJackpotWon } =
    useSimpleNotifications();

  // Protection against duplicate notifications
  const processedEventsRef = useRef<Set<string>>(new Set());

  // Function to handle jackpot events
  const handleJackpotEvent = useCallback(
    (jackpotData: JackpotEvent) => {
      const userWallet = userStats.userStats?.wallet;
      if (!userWallet) return;

      // Check if user is a winner
      const userWinner = jackpotData.data.winners.find(
        (winner) => winner.wallet === userWallet,
      );

      if (userWinner) {
        // Jackpot notification for winning user
        notifyJackpotWon(userWinner.amount, userWinner.txOut);
      }
    },
    [userStats.userStats?.wallet, notifyJackpotWon],
  );

  // Function to setup SSE event handlers
  const setupEventHandlers = useCallback(
    (eventSource: EventSource) => {
      // Event handling
      eventSource.onmessage = (event) => {
        try {
          const rawData = JSON.parse(event.data);

          // Handle jackpot events
          if (rawData.type === 'jackpot_won') {
            const jackpotData: JackpotEvent = rawData;
            handleJackpotEvent(jackpotData);
            return;
          }

          // Handle match resolution events
          if (rawData.type !== 'match_resolution') {
            return;
          }

          const data: MatchResolutionEvent = rawData;

          // 🛡️ Protection against duplicate events
          const eventKey = `${data.data?.matchId}-${data.type}-${Date.now()}`;
          if (processedEventsRef.current.has(eventKey)) {
            return;
          }
          processedEventsRef.current.add(eventKey);

          // Filter results for connected user
          const userResults = filterUserResults(
            data.data,
            userStats.userStats!.wallet,
          );

          if (userResults.length > 0) {
            // Separate refunds and payouts
            const refunds = userResults.filter(
              (result) => result.payout === result.amount,
            ); // Refund: payout = amount
            const payouts = userResults.filter(
              (result) => result.payout > result.amount,
            ); // Payout: payout > amount

            if (refunds.length > 0) {
              dispatch(
                setUserMatchResolution({
                  type: 'refund',
                  results: refunds,
                }),
              );

              const totalRefund = refunds.reduce(
                (sum, result) => sum + result.amount,
                0,
              );
              const firstRefundTxHash = refunds[0]?.transactionHash;

              notifyRefundReceived(totalRefund, firstRefundTxHash);
            }

            if (payouts.length > 0) {
              dispatch(
                setUserMatchResolution({
                  type: 'payout',
                  results: payouts,
                }),
              );

              const totalPayout = payouts.reduce(
                (sum, result) => sum + result.payout,
                0,
              );
              const firstTxHash = payouts[0]?.transactionHash;

              notifyPayoutReceived(totalPayout, firstTxHash);
            }
          }
        } catch (error) {
          logger.error('Error parsing SSE event in useMatchResolution', error, {
            component: 'useMatchResolution',
            action: 'onmessage',
          });
        }
      };

      // Error handling
      eventSource.onerror = (error) => {
        logger.error('SSE Error in useMatchResolution', error, {
          component: 'useMatchResolution',
          action: 'onerror',
        });

        // 1. Close current connection to avoid memory leaks
        if (eventSourceRef.current) {
          eventSourceRef.current.close();
          eventSourceRef.current = null;
        }

        // 2. Schedule automatic reconnection
        setTimeout(() => {
          // Restart SSE connection by recreating EventSource
          const newEventSource = new EventSource(
            `${
              process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:3001'
            }/api/events`,
          );
          eventSourceRef.current = newEventSource;
          setupEventHandlers(newEventSource);
        }, 5000);
      };
    },
    [
      userStats?.userStats?.wallet,
      dispatch,
      notifyPayoutReceived,
      notifyRefundReceived,
      handleJackpotEvent,
    ],
  );

  // SSE connection initialization
  useEffect(() => {
    if (!userStats?.userStats?.wallet) {
      return;
    }

    // Create SSE connection
    const eventSource = new EventSource(
      `${
        process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:3001'
      }/api/events`,
    );
    eventSourceRef.current = eventSource;

    // Setup event handlers
    setupEventHandlers(eventSource);

    // Cleanup function
    return () => {
      if (eventSourceRef.current) {
        eventSourceRef.current.close();
        eventSourceRef.current = null;
      }
    };
  }, [
    userStats?.userStats?.wallet,
    dispatch,
    notifyPayoutReceived,
    notifyRefundReceived,
    handleJackpotEvent,
  ]);

  // Cleanup state when wallet disconnects
  useEffect(() => {
    if (
      !userStats?.userStats?.wallet &&
      matchResolution.userResults.length > 0
    ) {
      dispatch(clearResolution());
    }
  }, [
    userStats?.userStats?.wallet,
    matchResolution.userResults.length,
    dispatch,
  ]);

  return {
    results: matchResolution.userResults,
    isLoading: matchResolution.isProcessing,
    error: null, // No error in current state
  };
};

/**
 * Filter match resolution results for the connected user
 */
function filterUserResults(
  event: MatchResolutionEvent['data'],
  userWallet: string,
): MatchResolutionResult[] {
  const userResults: MatchResolutionResult[] = [];

  // Process refunds
  if (event.refunds && event.refunds.length > 0) {
    event.refunds.forEach(
      (refund: {
        betId: string;
        userId: string;
        userWallet: string;
        amount: number;
        team: 'red' | 'blue';
        payout: number;
        transactionHash: string;
      }) => {
        // Direct verification with userWallet from backend
        if (refund.userWallet === userWallet) {
          userResults.push({
            betId: refund.betId,
            userId: refund.userId,
            amount: refund.amount,
            team: refund.team,
            payout: refund.payout, // For refund, payout = amount (refund)
            transactionHash: refund.transactionHash,
            referrerRoyalty: 0,
          });
        } else {
          logger.error('Skipping refund for user', {
            component: 'filterUserResults',
            action: 'refund',
            userWallet,
            refund,
          });
        }
      },
    );
  }

  // Process payouts
  if (event.payouts && event.payouts.length > 0) {
    event.payouts.forEach(
      (payout: {
        betId: string;
        userId: string;
        userWallet: string;
        amount: number;
        team: 'red' | 'blue';
        payout: number;
        transactionHash: string;
        referrerRoyalty?: number;
      }) => {
        if (payout.userWallet === userWallet) {
          userResults.push({
            betId: payout.betId,
            userId: payout.userId,
            amount: payout.amount,
            team: payout.team,
            payout: payout.payout, // Amount won
            transactionHash: payout.transactionHash,
            referrerRoyalty: payout.referrerRoyalty || 0,
          });
        }
      },
    );
  }

  return userResults;
}
