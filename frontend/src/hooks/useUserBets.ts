import { useWallet } from '@solana/wallet-adapter-react';
import { useCallback, useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';

import { logger } from '@/lib/logger';
import { RootState } from '@/redux';
import { useGameState } from '@/redux/hooks';
import {
  selectUserBets,
  setError,
  setUserBets,
  setUserBetsLoading,
} from '@/redux/slices/userBetsSlice';

import { useAutoFetchRateLimit } from './useRateLimit';

export function useUserBets() {
  const dispatch = useDispatch();
  const { publicKey } = useWallet();

  const { isAllowed: isAutoFetchAllowed } = useAutoFetchRateLimit();

  const userStats = useSelector(
    (state: RootState) => state.userStats.userStats,
  );

  const { currentMatch } = useGameState();
  const userBets = useSelector(selectUserBets);
  const [isInitialized, setIsInitialized] = useState(false);

  // Protection against multiple fetches
  const [isFetching, setIsFetching] = useState(false);

  // Function to fetch bets from backend
  const fetchUserBets = useCallback(
    async (userId: string) => {
      // Prevent multiple fetches
      if (isFetching) {
        return;
      }

      // Check that wallet is connected
      if (!publicKey) {
        return;
      }

      // Check rate limiting before making the request
      if (!isAutoFetchAllowed()) {
        return;
      }

      try {
        setIsFetching(true);
        dispatch(setUserBetsLoading(true));

        // Build URL with or without matchId
        let url = `${
          process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:3001'
        }/api/user-bets/${userId}`;
        if (currentMatch?.id) {
          url += `?matchId=${currentMatch.id}`;
        }

        const response = await fetch(url, {
          headers: {
            'x-user-wallet': publicKey.toString(),
          },
        });
        if (!response.ok) {
          throw new Error(`HTTP error! status: ${response.status}`);
        }

        const result = await response.json();

        if (result.success && result.data) {
          // Transform backend data to UserBet format
          const transformedBets = result.data.map((item: any) => ({
            betId: item.bet.id,
            matchId: item.bet.matchId,
            amount: parseFloat(item.bet.volume),
            team: item.bet.team,
            status: item.bet.txIn ? 'confirmed' : 'pending',
            txIn: item.bet.txIn || undefined,
            txOut: item.bet.txOut || undefined,
            invalidMatch: item.bet.invalidMatch || false,
            createdAt: item.bet.createdAt,
          }));

          dispatch(setUserBets(transformedBets));
        } else {
          logger.error(
            'Failed to fetch user bets',
            new Error(result.error || 'Failed to fetch user bets'),
            {
              component: 'useUserBets',
              action: 'fetchUserBets',
              userId,
              wallet: publicKey?.toString(),
            },
          );
          dispatch(setError(result.error || 'Failed to fetch user bets'));
        }
      } catch (error) {
        logger.error('Error fetching user bets', error, {
          component: 'useUserBets',
          action: 'fetchUserBets',
          userId,
          wallet: publicKey?.toString(),
        });
        dispatch(
          setError(
            error instanceof Error
              ? error.message
              : 'Failed to fetch user bets',
          ),
        );
      } finally {
        dispatch(setUserBetsLoading(false));
        setIsFetching(false);
      }
    },
    [dispatch, currentMatch?.id, isFetching, publicKey, isAutoFetchAllowed],
  );

  // Effect to initialize bets
  useEffect(() => {
    if (userStats?.id && !isInitialized && !isFetching) {
      fetchUserBets(userStats.id);
      setIsInitialized(true);
    }
  }, [userStats?.id, isInitialized, isFetching]);

  // Effect to clean up bets when match changes
  useEffect(() => {
    if (currentMatch?.id && userBets.length > 0) {
      // Check if we have bets from another match
      const betsFromOtherMatches = userBets.filter(
        (bet) => bet.matchId !== currentMatch.id,
      );

      if (betsFromOtherMatches.length > 0) {
        // Keep only bets from current match
        const currentMatchBets = userBets.filter(
          (bet) => bet.matchId === currentMatch.id,
        );
        dispatch(setUserBets(currentMatchBets));
      }
    }
  }, [currentMatch?.id, userBets, dispatch]);

  // Effect to handle disconnection
  useEffect(() => {
    if (!userStats?.id && isInitialized) {
      dispatch(setUserBets([]));
      setIsInitialized(false);
    }
  }, [userStats?.id, isInitialized, dispatch]);

  // Function to manually refresh
  const refreshUserBets = useCallback(() => {
    if (userStats?.id && !isFetching) {
      fetchUserBets(userStats.id);
    }
  }, [userStats?.id, fetchUserBets, isFetching]);

  // Function to get only bets from current match
  const getCurrentMatchBets = useCallback(() => {
    if (!currentMatch?.id) return [];
    return userBets.filter((bet) => bet.matchId === currentMatch.id);
  }, [currentMatch?.id, userBets]);

  return {
    userBets,
    currentMatchBets: getCurrentMatchBets(),
    refreshUserBets,
    isInitialized,
  };
}
