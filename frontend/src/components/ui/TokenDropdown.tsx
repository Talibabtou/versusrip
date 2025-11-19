'use client';

import Image from 'next/image';
import { useEffect, useRef, useState } from 'react';

const TOKEN_ADDRESS = 'ripZhE1S9Y5vm7M95BJkL3SrC4yXJE1CWbGnHiac7AJ';
const SOLSCAN_URL = `https://solscan.io/token/${TOKEN_ADDRESS}`;
const JUPITER_URL = `https://jup.ag/swap?sell=So11111111111111111111111111111111111111112&buy=${TOKEN_ADDRESS}`;

export function TokenDropdown() {
  const [isOpen, setIsOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Copy address to clipboard
  const copyAddress = async () => {
    try {
      await navigator.clipboard.writeText(TOKEN_ADDRESS);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error('Failed to copy: ', err);
    }
  };

  // Close dropdown when clicking outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    }

    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  return (
    <div className="relative" ref={dropdownRef}>
      {/* Dropdown Button */}
      <button
        onClick={() => setIsOpen(!isOpen)}
        className={`ffa-token-button flex items-center justify-center gap-1 px-4 py-2 font-bold border bg-transparent lg:landscape:gap-1 lg:landscape:px-4 lg:landscape:py-2 lg:landscape:font-bold portrait:gap-1 portrait:px-2 portrait:h-[1.75rem] rounded-lg transition-all duration-200 cursor-pointer ${
          isOpen
            ? 'border-purple-400 text-purple-400 bg-purple-500/10'
            : 'border-gray-700 text-gray-300 hover:border-purple-400 hover:text-purple-400 hover:bg-gray-800/30'
        }`}
      >
        <span className="text-sm font-semibold lg:landscape:text-sm portrait:text-xs portrait:font-semibold portrait:leading-none">
          $VS
        </span>
        <svg
          className={`w-4 h-4 lg:landscape:w-4 lg:landscape:h-4 portrait:w-3 portrait:h-3 flex-shrink-0 transition-transform duration-200 ${
            isOpen ? 'rotate-180' : ''
          }`}
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M19 9l-7 7-7-7"
          />
        </svg>
      </button>

      {/* Dropdown Menu */}
      {isOpen && (
        <div className="absolute left-1/2 transform -translate-x-1/2 portrait:left-5 portrait:transform-none top-full mt-2 w-96 lg:landscape:w-96 portrait:w-80 bg-gray-900 border border-gray-700 rounded-lg shadow-xl z-50">
          <div className="p-6 lg:landscape:p-6 portrait:p-5">
            {/* Header */}
            <div className="mb-6 lg:landscape:mb-6 portrait:mb-5 relative">
              {/* Token Logo */}
              <div className="absolute top-0 right-0">
                <Image
                  src="/offical logo.png"
                  alt="VS Token Logo"
                  width={96}
                  height={96}
                  className="w-24 h-24 lg:landscape:w-24 lg:landscape:h-24 portrait:w-20 portrait:h-20 opacity-80 rounded-full border-2 border-black"
                  priority
                />
              </div>
              <h3 className="text-xl lg:landscape:text-xl portrait:text-lg font-bold text-white mb-2 pr-32">
                $VS Token
              </h3>
              <p className="text-gray-300 text-base lg:landscape:text-base portrait:text-sm">
                Official token of Versus.rip
              </p>
            </div>

            {/* Token Address */}
            <div className="mb-6">
              <p className="text-gray-400 text-sm mb-3">Official address:</p>
              <div className="space-y-3">
                <button
                  onClick={copyAddress}
                  className={`w-full text-left p-4 rounded-lg transition-all duration-200 ${
                    copied
                      ? 'bg-green-600 text-white'
                      : 'bg-gray-800 hover:bg-gray-700 text-green-400'
                  }`}
                  title={copied ? 'Copied!' : 'Click to copy address'}
                >
                  <div className="flex items-center justify-between">
                    <code className="text-sm font-mono break-all flex-1 mr-3">
                      {TOKEN_ADDRESS}
                    </code>
                    {copied ? (
                      <svg
                        className="w-5 h-5 flex-shrink-0"
                        fill="currentColor"
                        viewBox="0 0 24 24"
                      >
                        <path d="M9,20.42L2.79,14.21L5.62,11.38L9,14.77L18.88,4.88L21.71,7.71L9,20.42Z" />
                      </svg>
                    ) : (
                      <svg
                        className="w-5 h-5 flex-shrink-0"
                        fill="currentColor"
                        viewBox="0 0 24 24"
                      >
                        <path d="M19,21H8V7H19M19,5H8A2,2 0 0,0 6,7V21A2,2 0 0,0 8,23H19A2,2 0 0,0 21,21V7A2,2 0 0,0 19,5M16,1H4A2,2 0 0,0 2,3V17H4V3H16V1Z" />
                      </svg>
                    )}
                  </div>
                  {copied && (
                    <p className="text-sm mt-2 text-green-100">
                      Address copied to clipboard!
                    </p>
                  )}
                </button>
                <a
                  href={SOLSCAN_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full px-4 py-3 bg-transparent text-blue-400 border border-blue-400 rounded-lg transition-all duration-200 flex items-center justify-center gap-2 hover:text-blue-300 hover:border-blue-300 hover:bg-gray-800/30 cursor-pointer"
                  title="View on Solscan"
                >
                  <svg
                    className="w-5 h-5"
                    fill="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path d="M14,3V5H17.59L7.76,14.83L9.17,16.24L19,6.41V10H21V3M19,19H5V5H12V3H5C3.89,3 3,3.9 3,5V19A2,2 0 0,0 5,21H19A2,2 0 0,0 21,19V12H19V19Z" />
                  </svg>
                  View on Solscan
                </a>
              </div>
            </div>

            {/* Buy Button */}
            <div className="space-y-3">
              <a
                href={JUPITER_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full bg-transparent text-pink-400 border border-pink-400 font-semibold py-3 px-6 rounded-lg transition-all duration-200 flex items-center justify-center gap-2 text-base hover:text-pink-300 hover:border-pink-300 hover:bg-gray-800/30 cursor-pointer"
              >
                <svg
                  className="w-5 h-5"
                  fill="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path d="M7,15H9C9,16.08 10.37,17 12,17C13.63,17 15,16.08 15,15C15,13.9 13.96,13 12.5,13H11.5C10.04,13 9,13.9 9,15H7M12,5A3.5,3.5 0 0,1 15.5,8.5A3.5,3.5 0 0,1 12,12A3.5,3.5 0 0,1 8.5,8.5A3.5,3.5 0 0,1 12,5M12,7A1.5,1.5 0 0,0 10.5,8.5A1.5,1.5 0 0,0 12,10A1.5,1.5 0 0,0 13.5,8.5A1.5,1.5 0 0,0 12,7M19,3H5C3.89,3 3,3.89 3,5V19A2,2 0 0,0 5,21H19A2,2 0 0,0 21,19V5C21,3.89 20.1,3 19,3M19,19H5V5H19V19Z" />
                </svg>
                Buy on Jupiter
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
