'use client';

import Image from 'next/image';
import { useEffect, useRef, useState } from 'react';

import { useReferralForm } from '@/hooks/useReferralForm';

import { ReferralFormContent } from './ReferralFormContent';

export function ReferralDropdown() {
  const { isLoading, hasInitiallyLoaded, userStats, connected } =
    useReferralForm();
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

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

  if (isLoading && !hasInitiallyLoaded && !userStats) {
    return (
      <div className="flex items-center gap-2 px-3 py-2 text-sm text-gray-400">
        <svg
          xmlns="http://www.w3.org/2000/svg"
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="text-white"
        >
          <path d="m11 17 2 2a1 1 0 1 0 3-3" />
          <path d="m14 14 2.5 2.5a1 1 0 1 0 3-3l-3.88-3.88a3 3 0 0 0-4.24 0l-.88.88a1 1 0 1 1-3-3l2.81-2.81a5.79 5.79 0 0 1 7.06-.87l.47.28a2 2 0 0 0 1.42.25L21 4" />
          <path d="m21 3 1 11h-2" />
          <path d="M3 3 2 14l6.5 6.5a1 1 0 1 0 3-3" />
          <path d="M3 4h8" />
        </svg>
        <span>Referral</span>
        <div className="w-4 h-4 border-2 border-gray-400 border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }

  return (
    <div className="relative" ref={dropdownRef}>
      {/* Referral Button */}
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center gap-2 px-4 py-2 text-sm text-gray-300 hover:text-purple-400 transition-colors duration-200 cursor-pointer group"
      >
        <div className="relative w-6 h-6">
          <Image
            src="/icons/gift-14-svgrepo-com.svg"
            alt="Referral"
            width={24}
            height={24}
            className="w-6 h-6 filter brightness-0 invert transition-opacity duration-200 group-hover:opacity-0"
          />
          <Image
            src="/icons/gift-14-svgrepo-com.svg"
            alt="Referral"
            width={24}
            height={24}
            className="w-6 h-6 filter brightness-0 invert absolute top-0 left-0 opacity-0 transition-opacity duration-200 group-hover:opacity-100"
            style={{
              filter:
                'brightness(0) invert(1) sepia(1) saturate(4) hue-rotate(220deg) brightness(0.8)',
            }}
          />
        </div>
        <span>Referral</span>
        <svg
          className={`w-4 h-4 transition-transform duration-200 ${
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

      {/* Dropdown Content */}
      {isOpen && (
        <div
          className={`absolute top-full mt-2 w-96 bg-gray-900 border border-gray-600 rounded-lg shadow-lg z-50 p-4 ${
            !connected ? 'left-[-100%]' : 'left-0'
          }`}
        >
          <ReferralFormContent variant="dropdown" />
        </div>
      )}
    </div>
  );
}
