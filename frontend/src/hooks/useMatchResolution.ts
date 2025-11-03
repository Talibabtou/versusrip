import { useEffect, useRef } from 'react';
import { useDispatch, useSelector } from 'react-redux';

import { AppDispatch, RootState } from '@/redux';
import { useUserStats } from '@/redux/hooks/specialized';
import {
  clearResolution,
  MatchResolutionResult,
  setUserMatchResolution,
} from '@/redux/slices/matchResolutionSlice';

import { useSimpleNotifications } from './useSimpleNotifications';

// Interface pour les événements de résolution de match
interface MatchResolutionEvent {
  type: 'match_resolution';
  data: {
    matchId: string;
    refunds?: Array<{
      betId: string;
      userId: string;
      userWallet: string; // 🆕 AJOUT : userWallet depuis le backend
      amount: number;
      team: 'red' | 'blue';
      payout: number;
      transactionHash: string;
    }>;
    payouts?: Array<{
      betId: string;
      userId: string;
      userWallet: string; // 🆕 AJOUT : userWallet depuis le backend
      amount: number;
      team: 'red' | 'blue';
      payout: number;
      transactionHash: string;
      referrerRoyalty?: number;
    }>;
    timestamp: string;
  };
}

/**
 * Hook SSE pour écouter les événements de résolution de match (refund/payout)
 * Filtre automatiquement les résultats pour l'utilisateur connecté
 */
export const useMatchResolution = () => {
  const dispatch = useDispatch<AppDispatch>();
  const eventSourceRef = useRef<EventSource | null>(null);

  // Récupération des données nécessaires depuis Redux
  const userStats = useUserStats();
  const matchResolution = useSelector(
    (state: RootState) => state.matchResolution,
  );

  // 🆕 AJOUT : Notifications pour les résolutions
  const { notifyPayoutReceived, notifyRefundReceived } =
    useSimpleNotifications();

  // 🛡️ Protection contre les notifications multiples
  const processedEventsRef = useRef<Set<string>>(new Set());

  // Fonction pour configurer les handlers d'événements SSE
  const setupEventHandlers = (eventSource: EventSource) => {
    // Gestion des événements
    eventSource.onmessage = (event) => {
      try {
        const data: MatchResolutionEvent = JSON.parse(event.data);

        // Vérification que c'est bien un événement de résolution de match
        if (data.type !== 'match_resolution') {
          return;
        }

        // 🛡️ Protection contre les événements dupliqués
        const eventKey = `${data.data?.matchId}-${data.type}-${Date.now()}`;
        if (processedEventsRef.current.has(eventKey)) {
          return;
        }
        processedEventsRef.current.add(eventKey);

        // Filtrage des résultats pour l'utilisateur connecté
        const userResults = filterUserResults(
          data.data,
          userStats.userStats!.wallet,
        );

        if (userResults.length > 0) {
          // Séparer les refunds et payouts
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

            // 🎯 SOLUTION : Une seule notification au lieu de plusieurs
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

            // 🎯 SOLUTION : Une seule notification au lieu de plusieurs
            const totalPayout = payouts.reduce(
              (sum, result) => sum + result.payout,
              0,
            );
            const firstTxHash = payouts[0]?.transactionHash;

            notifyPayoutReceived(totalPayout, firstTxHash);
          }
        }
      } catch (error) {
        console.error(
          '❌ [useMatchResolution] Error parsing SSE event:',
          error,
        );
        // ✅ IMPROVEMENT: Don't let error block the script
        // Error is logged but script continues
      }
    };

    // Error handling
    eventSource.onerror = (error) => {
      console.error('❌ SSE Error:', error);

      // 1. Close current connection to avoid memory leaks
      if (eventSourceRef.current) {
        eventSourceRef.current.close();
        eventSourceRef.current = null;
      }

      // 2. Schedule automatic reconnection
      setTimeout(() => {
        console.log('🔄 Attempting SSE reconnection...');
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
  };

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
  ]);

  // Cleanup state when wallet disconnects
  useEffect(() => {
    if (
      !userStats?.userStats?.wallet &&
      matchResolution.userResults.length > 0
    ) {
      //console.log("🔌 Wallet disconnected, cleaning up match results");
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
    //console.log(`   🔍 Processing ${event.refunds.length} refunds...`);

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
        // ✅ FIXED: Direct verification with userWallet from backend
        if (refund.userWallet === userWallet) {
          //console.log(`       ✅ MATCH ! Adding refund for user`);
          userResults.push({
            betId: refund.betId,
            userId: refund.userId,
            amount: refund.amount,
            team: refund.team,
            payout: refund.payout, // For refund, payout = amount (refund)
            transactionHash: refund.transactionHash,
            referrerRoyalty: 0, // No referral for refund
          });
        } else {
          console.log(`       ❌ skip`);
        }
      },
    );
  }

  // Process payouts
  if (event.payouts && event.payouts.length > 0) {
    //console.log(`   🔍 Processing ${event.payouts.length} payouts...`);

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
        /*console.log(
          `     🔍 Payout ${payout.betId}: userWallet=${payout.userWallet}, target=${userWallet}`
        );*/

        // ✅ FIXED: Direct verification with userWallet from backend
        if (payout.userWallet === userWallet) {
          //console.log(`       ✅ MATCH ! Adding payout for user`);
          userResults.push({
            betId: payout.betId,
            userId: payout.userId,
            amount: payout.amount,
            team: payout.team,
            payout: payout.payout, // Amount won
            transactionHash: payout.transactionHash,
            referrerRoyalty: payout.referrerRoyalty || 0,
          });
        } else {
          console.log(`       ❌ No match - skip`);
        }
      },
    );
  }

  return userResults;
}
