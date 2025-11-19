/**
 * Centralized error logging service
 * Only logs errors - no info/debug logs
 */

export interface ErrorContext {
  component?: string;
  action?: string;
  userId?: string;
  wallet?: string;
  matchId?: string;
  betId?: string;
  [key: string]: unknown;
}

class Logger {
  /**
   * Log an error with optional context
   */
  error(message: string, error?: unknown, context?: ErrorContext): void {
    // Always log to console in development
    if (process.env.NODE_ENV === 'development') {
      console.error('❌ [ERROR]', message, error, context);
    }

    // In production, you can send to error tracking service
    // Example: Sentry.captureException(error, { extra: { message, context } });
    if (process.env.NODE_ENV === 'production') {
      // TODO: Integrate with error tracking service (Sentry, LogRocket, etc.)
      console.error('❌ [ERROR]', message, error, context);
    }
  }

  /**
   * Log a warning (for important warnings that should be tracked)
   */
  warn(message: string, context?: ErrorContext): void {
    if (process.env.NODE_ENV === 'development') {
      console.warn('⚠️ [WARN]', message, context);
    }

    // In production, log warnings that might indicate issues
    if (process.env.NODE_ENV === 'production') {
      console.warn('⚠️ [WARN]', message, context);
    }
  }
}

export const logger = new Logger();
