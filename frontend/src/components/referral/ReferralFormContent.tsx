'use client';

import { useReferralForm } from '@/hooks/useReferralForm';

interface ReferralFormContentProps {
  variant?: 'dropdown' | 'section';
}

/**
 * Shared referral form content component
 * Used by both ReferralDropdown and ReferralSection
 */
export function ReferralFormContent({
  variant = 'dropdown',
}: ReferralFormContentProps) {
  const {
    connected,
    userStats,
    enteredReferrerCode,
    customReferralCode,
    isCreatingCode,
    copySuccess,
    createError,
    localReferrerSuccess,
    lastSuccessfulReferrerCode,
    localRefCodeSuccess,
    lastSuccessfulRefCode,
    isSettingReferrer,
    setReferrerError,
    setReferrerSuccess,
    setEnteredReferrerCode,
    setCustomReferralCode,
    clearErrors,
    handleCreateReferralCode,
    submitReferrerCode,
    copyReferralLink,
    isValidCustomCode,
    isValidReferralCode,
  } = useReferralForm();

  if (!connected) {
    return (
      <div className="text-center py-4">
        <p className="text-gray-400 text-sm mb-2">
          Connect your wallet to use referrals
        </p>
        {variant === 'dropdown' && (
          <div className="text-purple-400 text-xs">
            🤝 Share: Earn 1% • Join: Save 1% fees!
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Create/Show Referral Code Section */}
      <div className="border-b border-gray-700 pb-4">
        <h3 className="text-white font-semibold text-sm mb-3 flex items-center gap-2">
          <span>{variant === 'section' ? '📢' : ''}</span>
          <span>Share & Earn</span>
        </h3>

        {!(userStats?.refCode || localRefCodeSuccess) ? (
          <div className="space-y-3">
            <p className="text-gray-400 text-xs">
              Create your custom code and earn 1% of every SOL your friends bet
            </p>
            {variant === 'section' && (
              <p className="text-yellow-400 text-xs font-medium">
                💰 Creation fee: 0.1 SOL (one-time payment)
              </p>
            )}

            <div className="space-y-2">
              <div className="flex gap-2">
                <input
                  type="text"
                  value={customReferralCode}
                  onChange={(e) => {
                    const value = e.target.value;
                    const alphanumericOnly = value.replace(/[^A-Za-z0-9]/g, '');
                    setCustomReferralCode(alphanumericOnly);
                  }}
                  placeholder="YOUR-CODE"
                  className={`flex-1 bg-gray-700/50 border rounded-lg px-3 py-2 text-sm text-white placeholder-gray-400 focus:outline-none font-mono transition-all duration-200 ${
                    customReferralCode && !isValidCustomCode()
                      ? 'border-red-500 focus:border-red-400 focus:ring-1 focus:ring-red-400'
                      : 'border-gray-600 focus:border-purple-400 focus:ring-1 focus:ring-purple-400'
                  }`}
                  maxLength={20}
                />
                <button
                  onClick={handleCreateReferralCode}
                  disabled={!isValidCustomCode() || isCreatingCode}
                  className={
                    variant === 'dropdown'
                      ? `relative overflow-hidden group
                        bg-gradient-to-r from-purple-600 to-indigo-600
                        hover:from-purple-700 hover:to-indigo-700
                        disabled:from-purple-600/50 disabled:to-indigo-600/50
                        border border-purple-400/50
                        px-4 py-2 rounded-lg font-semibold text-white text-sm
                        transition-all duration-300 transform hover:scale-105
                        shadow-lg hover:shadow-purple-500/30
                        cursor-pointer disabled:cursor-not-allowed`
                      : `bg-purple-600 hover:bg-purple-700 disabled:bg-gray-600 disabled:cursor-not-allowed text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors duration-200 whitespace-nowrap`
                  }
                >
                  {variant === 'dropdown' && (
                    <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent transform -skew-x-12 group-hover:animate-pulse"></div>
                  )}
                  <div
                    className={variant === 'dropdown' ? 'relative z-10' : ''}
                  >
                    {isCreatingCode ? (
                      <span className="flex items-center justify-center gap-1">
                        <div className="w-3 h-3 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                        Creating...
                      </span>
                    ) : (
                      <span className="flex items-center justify-center gap-1">
                        {variant === 'dropdown' && <span>📢</span>}
                        <span>Create</span>
                      </span>
                    )}
                  </div>
                </button>
              </div>

              {customReferralCode && !isValidCustomCode() && (
                <p className="text-red-400 text-xs">
                  🔗 Code must be 3-20 characters, letters and numbers only
                </p>
              )}

              {createError && (
                <p className="text-red-400 text-xs">{createError}</p>
              )}

              <div className="text-xs text-gray-500 italic">
                💡 Choose a memorable code (3-20 characters, letters & numbers
                only)
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div
              className={`rounded-lg p-3 ${
                variant === 'dropdown'
                  ? 'bg-gray-700/50'
                  : 'bg-green-900/30 border border-green-500/50'
              }`}
            >
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs text-gray-400">Your Code:</span>
                <span
                  className={`font-mono font-bold ${
                    variant === 'dropdown'
                      ? 'text-purple-400'
                      : 'text-green-300'
                  }`}
                >
                  {userStats?.refCode || lastSuccessfulRefCode}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-xs text-gray-400">Share Link:</span>
                <button
                  onClick={copyReferralLink}
                  className={`text-xs transition-colors duration-200 cursor-pointer ${
                    variant === 'dropdown'
                      ? 'text-purple-400 hover:text-purple-300'
                      : copySuccess
                        ? 'bg-green-600 text-white px-3 py-1 rounded text-xs font-medium'
                        : 'bg-gray-700 hover:bg-gray-600 text-gray-300 px-3 py-1 rounded text-xs font-medium'
                  }`}
                >
                  {copySuccess
                    ? '✅ Copied!'
                    : variant === 'dropdown'
                      ? '📋 Copy'
                      : 'Copy Link'}
                </button>
              </div>
              <div className="text-xs text-gray-500 mt-1 break-all">
                versus.rip/{userStats?.refCode || lastSuccessfulRefCode}
              </div>
              {variant === 'section' && (
                <p className="text-green-400 text-xs mt-1">
                  Earnings: {userStats?.referralGain?.toFixed(4) || '0.0000'}{' '}
                  SOL
                </p>
              )}
            </div>
            <div className="text-xs text-gray-400 italic">
              💰 Earn 1% of your referrals&apos; betting volume!
            </div>
            {localRefCodeSuccess && variant === 'section' && (
              <div className="text-center">
                <p className="text-green-400 text-xs">
                  ✅ Referral code created successfully!
                </p>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Enter Referrer Code Section */}
      <div>
        <h3 className="text-white font-semibold text-sm mb-3 flex items-center gap-2">
          <span>{variant === 'section' ? '🎟️' : ''}</span>
          <span>
            {variant === 'section' ? 'Join with Code' : 'Join via Referral'}
          </span>
          {userStats?.referrerId && (
            <span className="text-green-400 text-xs">✅</span>
          )}
        </h3>

        {userStats?.referrerId || localReferrerSuccess ? (
          <div
            className={`rounded-lg p-3 ${
              variant === 'dropdown'
                ? 'bg-green-900/20 border border-green-600/30'
                : 'bg-blue-900/30 border border-blue-500/50'
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs text-gray-400">Your Referrer:</span>
              <span className="text-green-400 font-mono font-bold">
                {userStats?.referrerCode ||
                  lastSuccessfulReferrerCode ||
                  'Unknown Code'}
              </span>
            </div>
            <div
              className={`text-xs italic ${
                variant === 'dropdown' ? 'text-green-400' : 'text-blue-300'
              }`}
            >
              {variant === 'dropdown'
                ? "🎁 You're enjoying 4% fees instead of 5%!"
                : "✅ You're earning 1% fee discount on all bets!"}
            </div>
            {variant === 'section' &&
              localReferrerSuccess &&
              lastSuccessfulReferrerCode && (
                <p className="text-blue-400 text-xs mt-1">
                  Joined with code: {lastSuccessfulReferrerCode}
                </p>
              )}
          </div>
        ) : (
          <div className="space-y-3">
            {setReferrerError && (
              <div className="bg-red-900/20 border border-red-600/30 rounded-lg p-3">
                <p className="text-red-400 text-xs">{setReferrerError}</p>
                <button
                  onClick={clearErrors}
                  className="text-red-300 hover:text-red-200 text-xs mt-1"
                >
                  ✕ Clear
                </button>
              </div>
            )}

            {setReferrerSuccess && variant === 'dropdown' && (
              <div className="bg-green-900/20 border border-green-600/30 rounded-lg p-3">
                <p className="text-green-400 text-xs">
                  ✅ Referrer set successfully!
                </p>
              </div>
            )}

            <div className="flex gap-2">
              <input
                type="text"
                value={enteredReferrerCode}
                onChange={(e) => {
                  const value = e.target.value;
                  const alphanumericOnly = value.replace(/[^A-Za-z0-9]/g, '');
                  setEnteredReferrerCode(alphanumericOnly);
                }}
                placeholder={
                  variant === 'section' ? 'FRIEND-CODE' : 'ENTER CODE'
                }
                className="flex-1 bg-gray-700/50 border border-gray-600 rounded-lg px-3 py-2 text-sm text-white placeholder-gray-400 focus:outline-none focus:border-purple-400 focus:ring-1 focus:ring-purple-400 font-mono"
                maxLength={20}
              />
              <button
                onClick={submitReferrerCode}
                disabled={!enteredReferrerCode.trim() || isSettingReferrer}
                className={
                  variant === 'dropdown'
                    ? `relative overflow-hidden group
                      bg-gradient-to-r from-blue-600 to-cyan-600
                      hover:from-blue-700 hover:to-cyan-700
                      disabled:from-blue-600/50 disabled:to-cyan-600/50
                      border border-blue-400/50
                      px-4 py-2 rounded-lg font-semibold text-white text-sm
                      transition-all duration-300 transform hover:scale-105
                      shadow-lg hover:shadow-blue-500/30
                      cursor-pointer disabled:cursor-not-allowed`
                    : `bg-blue-600 hover:bg-blue-700 disabled:bg-gray-600 disabled:cursor-not-allowed text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors duration-200 whitespace-nowrap`
                }
              >
                {variant === 'dropdown' && (
                  <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent transform -skew-x-12 group-hover:animate-pulse"></div>
                )}
                <div
                  className={
                    variant === 'dropdown'
                      ? 'relative z-10 flex items-center justify-center gap-1'
                      : 'flex items-center justify-center gap-1'
                  }
                >
                  {isSettingReferrer ? (
                    <>
                      <div className="w-3 h-3 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                      <span>Joining...</span>
                    </>
                  ) : (
                    <>
                      {variant === 'dropdown' && <span>🔗</span>}
                      <span>Join</span>
                    </>
                  )}
                </div>
              </button>
            </div>
            {enteredReferrerCode &&
              !isValidReferralCode(enteredReferrerCode) && (
                <p className="text-red-400 text-xs">
                  {variant === 'section'
                    ? 'Invalid referral code format'
                    : '🔗 Code must be 3-20 characters, letters and numbers only'}
                </p>
              )}
            {setReferrerError && variant === 'section' && (
              <p className="text-red-400 text-xs">{setReferrerError}</p>
            )}
            <div className="text-xs text-gray-400 italic">
              🎁 Get 1% reduced fees on all your bets!
            </div>
          </div>
        )}
      </div>

      {/* Stats Section - Only in dropdown */}
      {variant === 'dropdown' && userStats && (
        <div className="border-t border-gray-700 pt-4">
          <h3 className="text-white font-semibold text-sm mb-3 flex items-center gap-2">
            <span>Your Referral Stats</span>
          </h3>
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="bg-gray-700/30 rounded-lg p-2">
              <div className="text-gray-400">People Referred</div>
              <div className="text-white font-semibold">
                {userStats.refCount}
              </div>
            </div>
            <div className="bg-gray-700/30 rounded-lg p-2">
              <div className="text-gray-400">Referral Earnings</div>
              <div className="text-green-400 font-semibold">
                {userStats.referralGain.toFixed(4)} SOL
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Success Messages - Only in section */}
      {variant === 'section' && setReferrerSuccess && (
        <div className="text-center">
          <p className="text-green-400 text-xs">
            ✅ Referrer set successfully!
          </p>
        </div>
      )}
    </div>
  );
}
