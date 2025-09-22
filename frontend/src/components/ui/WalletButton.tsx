'use client';

import { WalletMultiButton } from '@solana/wallet-adapter-react-ui';
import { useEffect, useState } from 'react';

export function WalletButton() {
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  // Don't render anything until the component is mounted on the client
  if (!isMounted) {
    return (
      <div className="wallet-adapter-button wallet-adapter-button-trigger mobile-wallet-compact">
        <div className="wallet-adapter-button-start-icon">
          <i className="wallet-adapter-button-start-icon">
            <svg
              width="16"
              height="16"
              viewBox="0 0 16 16"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path
                d="M8 0C3.6 0 0 3.6 0 8C0 12.4 3.6 16 8 16C12.4 16 16 12.4 8 0ZM8 14C4.7 14 2 11.3 2 8C2 4.7 4.7 2 8 2C11.3 2 14 4.7 14 8C14 11.3 11.3 14 8 14Z"
                fill="currentColor"
              />
            </svg>
          </i>
        </div>
        <span className="portrait:hidden landscape:inline">Select Wallet</span>
        <span className="portrait:inline landscape:hidden">Wallet</span>
      </div>
    );
  }

  return (
    <div className="mobile-wallet-compact">
      <WalletMultiButton />
    </div>
  );
}
