'use client';

import { useReferralForm } from '@/hooks/useReferralForm';

import { ReferralFormContent } from './ReferralFormContent';

export function ReferralSection() {
  const { isLoading, hasInitiallyLoaded, userStats } = useReferralForm();

  if (isLoading && !hasInitiallyLoaded && !userStats) {
    return (
      <div className="bg-gray-900/50 rounded-lg p-4">
        <div className="text-center py-6 text-gray-400">
          <p className="text-sm">Loading referral data...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-gray-900/50 rounded-lg p-4">
      {/* Section Title */}
      <div className="text-center mb-4">
        <h2 className="text-lg font-bold text-white flex items-center justify-center gap-2">
          <span>🤝</span>
          <span>Referral System</span>
        </h2>
        <p className="text-gray-400 text-xs mt-1">
          Share: Earn 1% • Join: Save 1% fees!
        </p>
      </div>

      <ReferralFormContent variant="section" />
    </div>
  );
}
