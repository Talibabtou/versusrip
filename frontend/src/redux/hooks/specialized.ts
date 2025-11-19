import { useCallback, useMemo } from 'react';
import { useDispatch, useSelector } from 'react-redux';

import { AppDispatch, RootState } from '../index';
import {
  selectBetsByTeam,
  selectConfirmedBets,
  selectCurrentUser,
  selectPendingBets,
  selectTotalBetAmount,
  selectTotalBetsByTeam,
  selectUserBets,
  selectUserBetsError,
  selectUserBetsLoading,
} from '../slices/userBetsSlice';
import {
  fetchUserStats,
  selectUserStats,
  selectUserStatsError,
  selectUserStatsLoading,
} from '../slices/userStatsSlice';

// Hook for user info
export const useCurrentUser = () => useSelector(selectCurrentUser);

// Hook for all bets
export const useUserBets = () => useSelector(selectUserBets);

// Hook for loading state
export const useUserBetsLoading = () => useSelector(selectUserBetsLoading);

// Hook for errors
export const useUserBetsError = () => useSelector(selectUserBetsError);

// Hook for confirmed bets
export const useConfirmedBets = () => useSelector(selectConfirmedBets);

// Hook for pending bets
export const usePendingBets = () => useSelector(selectPendingBets);

// Hook for total bet amount
export const useTotalBetAmount = () => useSelector(selectTotalBetAmount);

// Hook for bets by team
export const useBetsByTeam = (team: 'red' | 'blue') =>
  useSelector((state: RootState) => selectBetsByTeam(state, team));

// Hook for total bets by team
export const useTotalBetsByTeam = (team: 'red' | 'blue') =>
  useSelector((state: RootState) => selectTotalBetsByTeam(state, team));

// Combined hook for all userBets info
export const useUserBetsState = () => {
  const currentUser = useCurrentUser();
  const userBets = useUserBets();
  const isLoading = useUserBetsLoading();
  const error = useUserBetsError();
  const confirmedBets = useConfirmedBets();
  const pendingBets = usePendingBets();
  const totalBetAmount = useTotalBetAmount();

  return {
    currentUser,
    userBets,
    isLoading,
    error,
    confirmedBets,
    pendingBets,
    totalBetAmount,
  };
};

// Hook for connection state
export const useConnection = () => {
  return useSelector((state: RootState) => state.connection);
};

// Hook for match state
export const useMatch = () => {
  return useSelector((state: RootState) => state.match);
};

// Hook for users state
export const useUsers = () => {
  return useSelector((state: RootState) => state.users);
};

// Match history is now handled by globalStatsSlice via SSE

// Hook for global stats (leaderboard + match history)
export const useGlobalStats = () => {
  return useSelector((state: RootState) => state.globalStats);
};

// Hook for referral state - now reads from userStatsSlice - MEMOIZED
export const useReferral = () => {
  const userStats = useSelector(
    (state: RootState) => state.userStats.userStats,
  );

  return useMemo(
    () => ({
      userReferralCode: userStats?.refCode || null,
      hasReferrer: !!userStats?.referrerCode,
      referrerCode: userStats?.referrerCode || null,
    }),
    [userStats?.refCode, userStats?.referrerCode],
  );
};

// Compatibility hooks for existing components - MEMOIZED
export const useGameState = () => {
  const connection = useConnection();
  const match = useMatch();
  const users = useUsers();
  const referral = useReferral();

  return useMemo(
    () => ({
      // Connection data
      isConnected: connection.isConnected,
      connectionError: connection.connectionError,

      // Match data
      currentPhase: match.currentPhase,
      currentMatch: match.currentMatch,
      lastUpdate: match.lastUpdate,

      // Users data (divided by 2 because we have 2 SSE connections per user)
      connectedUsers: Math.ceil(users.connectedUsers / 2),

      // Referral data
      referral: {
        userReferralCode: referral.userReferralCode,
        hasReferrer: referral.hasReferrer,
        referrerCode: referral.referrerCode,
      },
    }),
    [
      connection.isConnected,
      connection.connectionError,
      match.currentPhase,
      match.currentMatch,
      match.lastUpdate,
      users.connectedUsers,
      referral.userReferralCode,
      referral.hasReferrer,
      referral.referrerCode,
    ],
  );
};

// Individual hooks for specific data
export const useCurrentPhase = () => {
  return useSelector((state: RootState) => state.match.currentPhase);
};

export const useCurrentMatch = () => {
  return useSelector((state: RootState) => state.match.currentMatch);
};

export const useConnectionStatus = () => {
  const isConnected = useSelector(
    (state: RootState) => state.connection.isConnected,
  );
  const error = useSelector(
    (state: RootState) => state.connection.connectionError,
  );

  return useMemo(
    () => ({
      isConnected,
      error,
    }),
    [isConnected, error],
  );
};

export const useConnectedUsers = () => {
  return useSelector((state: RootState) => state.users.connectedUsers);
};

// Match history is now handled by useStats hook via API

// Hook pour les stats utilisateur
export const useUserStats = () => {
  const dispatch = useDispatch<AppDispatch>();
  const userStats = useSelector(selectUserStats);
  const isLoading = useSelector(selectUserStatsLoading);
  const error = useSelector(selectUserStatsError);

  const fetchStats = useCallback(
    async (wallet: string) => {
      // ✅ Retourne une Promise pour pouvoir utiliser .finally()
      return dispatch(fetchUserStats(wallet)).unwrap();
    },
    [dispatch],
  );

  return { userStats, isLoading, error, fetchStats };
};
