import { useCallback } from 'react';
import { useDispatch } from 'react-redux';

import { AppDispatch } from '@/redux';
import {
  addNotification as addNotificationAction,
  type NotificationType,
  removeNotification as removeNotificationAction,
} from '@/redux/slices/notificationSlice';

/**
 * Hook simple pour les notifications
 * L'auto-suppression est gérée par NotificationSystem
 */
export function useSimpleNotifications() {
  const dispatch = useDispatch<AppDispatch>();

  const addNotification = useCallback(
    (
      type: NotificationType,
      options: {
        txHash?: string;
        amount?: number;
        team?: 'red' | 'blue';
        customMessage?: string;
      } = {},
    ) => {
      // Créer la notification (le timeout sera géré par NotificationSystem)
      dispatch(addNotificationAction({ type, options }));
      const notificationId = `${Date.now()}-${Math.random()
        .toString(36)
        .substr(2, 9)}`;
      /*console.log(
        `🔔 [useSimpleNotifications] Notification créée: ${type} (${notificationId})`
      );*/
      return notificationId;
    },
    [dispatch],
  );

  const removeNotification = useCallback(
    (id: string) => {
      //console.log(`🗑️ [useSimpleNotifications] Suppression manuelle de ${id}`);
      dispatch(removeNotificationAction(id));
    },
    [dispatch],
  );

  const clearAllNotifications = useCallback(() => {
    /*console.log(
      `🧹 [useSimpleNotifications] Nettoyage de toutes les notifications`
    );*/
    dispatch({ type: 'notifications/clearAllNotifications' });
  }, [dispatch]);

  // Helper functions
  const notifyWalletConnected = useCallback(() => {
    return addNotification('wallet_connected');
  }, [addNotification]);

  const notifyPayoutReceived = useCallback(
    (amount: number, txHash?: string) => {
      return addNotification('payout_received', { amount, txHash });
    },
    [addNotification],
  );

  const notifyRefundReceived = useCallback(
    (amount: number, txHash?: string) => {
      return addNotification('refund_received', { amount, txHash });
    },
    [addNotification],
  );

  const notifyJackpotWon = useCallback(
    (amount: number, txHash?: string) => {
      return addNotification('jackpot_won', { amount, txHash });
    },
    [addNotification],
  );

  return {
    addNotification,
    removeNotification,
    clearAllNotifications,
    notifyWalletConnected,
    notifyPayoutReceived,
    notifyRefundReceived,
    notifyJackpotWon,
  };
}
