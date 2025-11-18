'use client';

import { useEffect, useRef } from 'react';
import { useDispatch, useSelector } from 'react-redux';

import { AppDispatch } from '@/redux';
import {
  clearAllNotifications,
  NOTIFICATION_TYPES,
  removeNotification as removeNotificationAction,
  selectNotifications,
} from '@/redux/slices/notificationSlice';

// 🎉 GIFs de célébration pour les jackpots
const CELEBRATION_GIFS = [
  '/gifs/celebration/peepoparty.gif',
  '/gifs/celebration/pepe-chunky.gif',
  '/gifs/celebration/pepe-costume.gif',
  '/gifs/celebration/pepe-hack-hack.gif',
  '/gifs/celebration/pepe-hat.gif',
  '/gifs/celebration/pepe-kiss.gif',
  '/gifs/celebration/pepe-money.gif',
  '/gifs/celebration/pepe-wizard.gif',
  '/gifs/celebration/pepe.gif',
  '/gifs/celebration/pepeagain.gif',
  '/gifs/celebration/terry.gif',
];

export function NotificationSystem() {
  const dispatch = useDispatch<AppDispatch>();
  const notifications = useSelector(selectNotifications);
  const timeoutsRef = useRef<Map<string, NodeJS.Timeout>>(new Map());

  // 🎉 Fonction pour obtenir la même GIF deux fois pour la symétrie
  const getRandomCelebrationGif = () => {
    const randomIndex = Math.floor(Math.random() * CELEBRATION_GIFS.length);
    const selectedGif = CELEBRATION_GIFS[randomIndex];
    return [selectedGif, selectedGif]; // Même GIF deux fois pour la symétrie
  };

  // Clear all notifications on page change
  useEffect(() => {
    const handleRouteChange = () => {
      dispatch(clearAllNotifications());
    };

    // Listen for route changes
    window.addEventListener('beforeunload', handleRouteChange);

    return () => {
      window.removeEventListener('beforeunload', handleRouteChange);
    };
  }, [dispatch]);

  // Auto-remove notifications based on their duration
  useEffect(() => {
    notifications.forEach((notification) => {
      // Skip if timeout already exists for this notification
      if (timeoutsRef.current.has(notification.id)) {
        return;
      }

      const config = NOTIFICATION_TYPES[notification.type];

      const timeout = setTimeout(() => {
        const element = document.querySelector(
          `[data-notification-id="${notification.id}"]`,
        );
        if (element) {
          element.classList.add('exiting');
          setTimeout(() => {
            dispatch(removeNotificationAction(notification.id));
            timeoutsRef.current.delete(notification.id);
          }, 100);
        } else {
          dispatch(removeNotificationAction(notification.id));
          timeoutsRef.current.delete(notification.id);
        }
      }, config.duration);

      timeoutsRef.current.set(notification.id, timeout);
    });

    // Cleanup timeouts for removed notifications
    const currentIds = new Set(notifications.map((n) => n.id));
    timeoutsRef.current.forEach((timeout, id) => {
      if (!currentIds.has(id)) {
        clearTimeout(timeout);
        timeoutsRef.current.delete(id);
      }
    });
  }, [notifications, dispatch]);

  const removeNotification = (id: string) => {
    dispatch(removeNotificationAction(id));
  };

  if (notifications.length === 0) {
    return null;
  }

  return (
    <>
      {/* Notification Display Area */}
      <div className="fixed bottom-4 right-4 z-[60] space-y-2 pointer-events-none">
        {notifications.map((notification, index) => {
          const config = NOTIFICATION_TYPES[notification.type];

          // 🎮 STYLE ARCADE pour refund, payout et jackpot
          const isArcadeStyle =
            notification.type === 'refund_received' ||
            notification.type === 'payout_received' ||
            notification.type === 'jackpot_won';

          // 🎉 GIFs pour les jackpots (même GIF deux fois pour la symétrie)
          const celebrationGifs =
            notification.type === 'jackpot_won'
              ? getRandomCelebrationGif()
              : null;

          return (
            <div
              key={notification.id}
              data-notification-id={notification.id}
              data-notification-type={notification.type}
              className={`
                ${
                  isArcadeStyle
                    ? `notification-arcade notification-${notification.type}`
                    : `${config.bgColor} ${config.borderColor} ${config.textColor}`
                }
                border-2 rounded-lg shadow-lg backdrop-blur-sm
                pointer-events-auto
                notification-item
                ${
                  isArcadeStyle
                    ? 'p-6 min-w-96 max-w-md'
                    : 'p-3 min-w-80 max-w-96'
                }
              `}
              style={{
                animationDelay: `${index * 20}ms`,
                ...(isArcadeStyle && {
                  background:
                    'linear-gradient(45deg, rgba(0,0,0,0.9), rgba(26,26,26,0.9))',
                  color:
                    notification.type === 'jackpot_won'
                      ? '#FFD700' // Gold
                      : notification.type === 'payout_received'
                        ? '#3BD825'
                        : '#2596be',
                  border: `2px solid ${
                    notification.type === 'jackpot_won'
                      ? '#FFD700' // Gold
                      : notification.type === 'payout_received'
                        ? '#3BD825'
                        : '#2596be'
                  }`,
                  boxShadow: `0 0 10px ${
                    notification.type === 'jackpot_won'
                      ? '#FFD700' // Gold
                      : notification.type === 'payout_received'
                        ? '#3BD825'
                        : '#2596be'
                  }`,
                  fontFamily: "'Orbitron', sans-serif",
                  height:
                    notification.type === 'jackpot_won' ? '160px' : '150px',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'center',
                  alignItems: 'center',
                  position: 'relative',
                  '--glow-color':
                    notification.type === 'jackpot_won'
                      ? '#FFD700' // Gold
                      : notification.type === 'payout_received'
                        ? '#3BD825'
                        : '#2596be',
                }),
              }}
            >
              {isArcadeStyle ? (
                // 🎮 STYLE ARCADE pour refund/payout
                <>
                  <h3
                    style={{
                      margin: '0 0 15px 0',
                      fontSize: '16px',
                      textTransform: 'uppercase',
                      fontWeight: 'bold',
                    }}
                  >
                    {notification.type === 'jackpot_won'
                      ? '💎 JACKPOT 💎'
                      : notification.type === 'payout_received'
                        ? 'Payout Received'
                        : 'Refund Received'}
                  </h3>
                  <div
                    style={{
                      fontSize: '28px',
                      fontWeight: 'bold',
                      marginBottom: '15px',
                      textAlign: 'center',
                    }}
                  >
                    {notification.type === 'jackpot_won'
                      ? notification.message.replace('Jackpot won - ', '') // Juste le montant pour les jackpots
                      : notification.message.replace(
                          /^(Payout received - |Refund received - )/,
                          '',
                        )}
                  </div>
                  {notification.txHash && (
                    <div
                      style={{
                        fontSize: '12px',
                        textAlign: 'center',
                        wordBreak: 'break-all',
                        fontFamily: 'Arial, sans-serif',
                        marginTop: '5px',
                      }}
                    >
                      <a
                        href={`https://solscan.io/tx/${notification.txHash}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{
                          color:
                            notification.type === 'jackpot_won'
                              ? '#FFD700'
                              : notification.type === 'payout_received'
                                ? '#3BD825'
                                : '#2596be',
                          textDecoration: 'underline',
                          fontFamily: 'monospace',
                        }}
                      >
                        {notification.txHash.slice(0, 8)}...
                        {notification.txHash.slice(-8)}
                      </a>
                    </div>
                  )}
                  <button
                    onClick={() => removeNotification(notification.id)}
                    style={{
                      position: 'absolute',
                      top: '10px',
                      right: '10px',
                      background: 'none',
                      border: 'none',
                      color:
                        notification.type === 'jackpot_won'
                          ? '#FFD700'
                          : notification.type === 'payout_received'
                            ? '#3BD825'
                            : '#2596be',
                      fontSize: '20px',
                      cursor: 'pointer',
                      transition: 'text-shadow 0.3s ease',
                    }}
                    onMouseEnter={(e) =>
                      (e.currentTarget.style.textShadow = `0 0 5px ${
                        notification.type === 'jackpot_won'
                          ? '#FFD700'
                          : notification.type === 'payout_received'
                            ? '#3BD825'
                            : '#2596be'
                      }`)
                    }
                    onMouseLeave={(e) =>
                      (e.currentTarget.style.textShadow = 'none')
                    }
                  >
                    ✕
                  </button>

                  {/* 🎉 GIFs de célébration pour les jackpots */}
                  {celebrationGifs && (
                    <>
                      <img
                        src={celebrationGifs[0]}
                        alt="Celebration"
                        style={{
                          position: 'absolute',
                          bottom: '8px',
                          left: '8px',
                          width: '48px',
                          height: '48px',
                          objectFit: 'contain',
                          borderRadius: '4px',
                          zIndex: 10,
                        }}
                      />
                      <img
                        src={celebrationGifs[1]}
                        alt="Celebration"
                        style={{
                          position: 'absolute',
                          bottom: '8px',
                          right: '8px',
                          width: '48px',
                          height: '48px',
                          objectFit: 'contain',
                          borderRadius: '4px',
                          zIndex: 10,
                          transform: 'scaleX(-1)', // 🔄 Symétrie horizontale pour la droite
                        }}
                      />
                    </>
                  )}
                </>
              ) : (
                // 📱 STYLE NORMAL pour les autres notifications
                <div className="flex items-center gap-3">
                  <span className="text-xl flex-shrink-0 flex items-center justify-center">
                    {config.icon}
                  </span>
                  <div className="flex-1 min-w-0 flex flex-col justify-center">
                    {notification.title && (
                      <div className="font-semibold text-base mb-1">
                        {notification.title}
                      </div>
                    )}
                    <div className="text-base opacity-90 break-words">
                      {notification.message}
                    </div>
                    {notification.txHash && (
                      <div className="text-xs opacity-70 mt-1 font-mono">
                        TX:{' '}
                        <a
                          href={`https://solscan.io/tx/${notification.txHash}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-blue-300 hover:text-blue-200 underline hover:no-underline transition-colors"
                        >
                          {notification.txHash.slice(0, 8)}...
                          {notification.txHash.slice(-8)}
                        </a>
                      </div>
                    )}
                  </div>
                  <button
                    onClick={() => removeNotification(notification.id)}
                    className="text-current opacity-70 hover:opacity-100 flex-shrink-0 ml-2 transition-all duration-200 hover:scale-110 text-lg font-bold cursor-pointer"
                  >
                    ×
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Animations avec style arcade */}
      <style jsx>{`
        .notification-item {
          opacity: 0;
          transform: translateY(10px);
          animation: fadeInUp 0.2s ease-out forwards;
        }

        .notification-item.exiting {
          animation: fadeOut 0.15s ease-in forwards;
        }

        /* 🎮 ANIMATION GLOW pour refund/payout */
        .notification-item[data-notification-type='refund_received'],
        .notification-item[data-notification-type='payout_received'] {
          animation:
            fadeInUp 0.2s ease-out forwards,
            glow 2s infinite;
        }

        @keyframes fadeInUp {
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }

        @keyframes fadeOut {
          to {
            opacity: 0;
            transform: translateY(-10px);
          }
        }

        @keyframes glow {
          0% {
            box-shadow:
              0 0 5px var(--glow-color),
              0 0 10px var(--glow-color),
              0 0 15px var(--glow-color),
              0 0 20px var(--glow-color);
          }
          50% {
            box-shadow:
              0 0 10px var(--glow-color),
              0 0 20px var(--glow-color),
              0 0 30px var(--glow-color),
              0 0 40px var(--glow-color);
          }
          100% {
            box-shadow:
              0 0 5px var(--glow-color),
              0 0 10px var(--glow-color),
              0 0 15px var(--glow-color),
              0 0 20px var(--glow-color);
          }
        }
      `}</style>
    </>
  );
}
