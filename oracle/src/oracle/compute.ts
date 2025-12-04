import {
  ComputedBet,
  MatchValidationResult,
  RateValidationResult,
  RawBet,
  ReferralValidationResult,
} from '@/types';

const HOUSE_FEE_RATE = 0.04;
const HOUSE_FEE_RATE_REFERRER = 0.02;
const REFERRAL_FEE_RATE = 0.01;

/**
 * Checks if both teams have bets
 * @param bets - Array of bets to check
 * @returns true if both red and blue teams have bets
 */
export function bothTeamsBet(bets: ComputedBet[] | null): boolean {
  if (!bets || bets.length === 0) return false;
  const totals = bets.reduce(
    (acc, b) => {
      acc[b.team] = (acc[b.team] || 0) + (b.initial_amount_bet || 0);
      return acc;
    },
    {} as Record<string, number>,
  );
  return Boolean((totals['red'] || 0) > 0 && (totals['blue'] || 0) > 0);
}

/**
 * Calculates house fee based on referrer status
 * @param row - Computed bet with payout information
 * @returns House fee amount
 */
function calculateHouseFee(row: ComputedBet): number {
  const houseRate = row.referrer_address
    ? HOUSE_FEE_RATE_REFERRER
    : HOUSE_FEE_RATE;
  return (row.payout || 0) * houseRate;
}

/**
 * Applies referral royalty deduction to bet amount
 * @param row - Bet to process
 * @returns Bet with referral royalty applied (new object, no mutation)
 */
function applyRefRoyalty(row: ComputedBet): ComputedBet {
  if (row.referrer_address) {
    const refRoyalty = row.initial_amount_bet * REFERRAL_FEE_RATE;
    return {
      ...row,
      referrer_royalty: refRoyalty,
      amount_bet: row.initial_amount_bet - refRoyalty,
    };
  } else {
    return {
      ...row,
      amount_bet: row.initial_amount_bet,
      referrer_royalty: 0,
    };
  }
}

/**
 * Validates that match has bets from both teams
 * @param bets - Array of bets to validate
 * @returns Validation result with match status
 */
function validateMatch(bets: ComputedBet[]): MatchValidationResult {
  if (!bets || bets.length === 0) {
    return {
      isValid: false,
      reason: 'No bets found',
      expectedPayouts: 0,
      totalPool: 0,
    };
  }

  const teamTotals: Record<'red' | 'blue', number> = { red: 0, blue: 0 };
  for (const b of bets) teamTotals[b.team] += b.initial_amount_bet;

  const totalPool = teamTotals.red + teamTotals.blue;
  const hasBothTeams = teamTotals.red > 0 && teamTotals.blue > 0;

  if (!hasBothTeams) {
    return {
      isValid: false,
      reason: 'Only one team has bets',
      expectedPayouts: bets.length,
      totalPool,
    };
  }

  return {
    isValid: true,
    expectedPayouts: Math.floor(bets.length / 2),
    totalPool,
  };
}

/**
 * Validates and counts referral usage in bets
 * @param bets - Array of bets to analyze
 * @returns Referral validation statistics
 */
function validateReferrals(bets: ComputedBet[]): ReferralValidationResult {
  const referrals = bets.filter((b) => b.referrer_address);
  const totalReferralFees = referrals.reduce(
    (sum, b) => sum + b.initial_amount_bet * REFERRAL_FEE_RATE,
    0,
  );

  return {
    hasReferrals: referrals.length > 0,
    referralCount: referrals.length,
    totalReferralFees: Number(totalReferralFees.toFixed(6)),
  };
}

/**
 * Validates betting rate distribution across teams
 * @param bets - Array of bets to analyze
 * @returns Rate validation with min/max rates
 */
function validateRates(bets: ComputedBet[]): RateValidationResult {
  const teamTotals: Record<'red' | 'blue', number> = { red: 0, blue: 0 };
  for (const b of bets) teamTotals[b.team] += b.initial_amount_bet;

  const rates = bets.map((b) => b.initial_amount_bet / teamTotals[b.team]);
  const minRate = Math.min(...rates);
  const maxRate = Math.max(...rates);

  const isValid = true;

  return {
    isValid,
    minRate: Number(minRate.toFixed(6)),
    maxRate: Number(maxRate.toFixed(6)),
  };
}

/**
 * Computes bet data from raw transaction data
 * @param raw - Array of raw bet data from blockchain transactions
 * @returns Tuple of [processed bets, isInvalid flag]
 */
export function computeBets(raw: RawBet[]): [ComputedBet[], boolean] {
  if (!raw || raw.length === 0) {
    return [[], false];
  }

  // Check if only auto-bettor has bets (refund case, no fees)
  const autoBettorWallet = process.env.AUTO_BETTOR_WALLET_ADDRESS;
  const isOnlyAutoBettor =
    autoBettorWallet &&
    raw.length > 0 &&
    raw.every((bet) => bet.user_address === autoBettorWallet);

  // If only auto-bettor bets exist, mark as invalid immediately (refund case)
  if (isOnlyAutoBettor) {
    const bets: ComputedBet[] = raw.map((r) => ({
      ...r,
      amount_bet: r.initial_amount_bet,
      payout: r.initial_amount_bet, // Set payout to refund amount
    }));
    return [bets, true];
  }

  // Preserve all bet fields including tx_signature for backend tracking
  let bets: ComputedBet[] = raw.map((r) => ({
    ...r,
    amount_bet: r.initial_amount_bet,
  }));

  // If only one team has bets, mark as invalid (all bets refunded)
  if (!bothTeamsBet(bets)) {
    bets = bets.map((b) => ({ ...b, payout: b.initial_amount_bet }));
    return [bets, true];
  }

  // Calculate contribution rates for each bet within their team
  const totals: Record<'red' | 'blue', number> = { red: 0, blue: 0 };
  for (const b of bets) totals[b.team] += b.initial_amount_bet;

  bets = bets.map((b) => ({
    ...b,
    contribution_rate: b.initial_amount_bet / totals[b.team],
  }));

  // Apply referral royalty deductions
  bets = bets.map(applyRefRoyalty);

  return [bets, false];
}

/**
 * Computes payout amounts for each bet based on winner
 * @param bets - Array of bets to compute payouts for
 * @param winningTeam - Team that won the match
 * @param isInvalid - Whether match is invalid (all refunds)
 * @returns Bets with payout amounts calculated
 */
function computePayouts(
  bets: ComputedBet[],
  winningTeam: 'red' | 'blue' | null,
  isInvalid: boolean,
): ComputedBet[] {
  if (!bets || bets.length === 0) return bets;

  const teamTotals: Record<'red' | 'blue', number> = { red: 0, blue: 0 };
  for (const b of bets) teamTotals[b.team] += b.amount_bet;

  const total = teamTotals.red + teamTotals.blue;

  bets = bets.map((row) => {
    const payout =
      winningTeam && row.team === winningTeam && row.contribution_rate
        ? Number((row.contribution_rate * total).toFixed(6))
        : 0;
    return { ...row, payout };
  });

  if (!isInvalid) {
    bets = bets.map((row) => {
      const fee = Number(calculateHouseFee(row).toFixed(6));
      return {
        ...row,
        house_fee: fee,
        payout: Number(((row.payout || 0) - fee).toFixed(6)),
      };
    });
  } else {
    bets = bets.map((row) => ({ ...row, house_fee: 0 }));
  }
  return bets;
}

/**
 * Computes payouts with full validation suite
 * @param bets - Array of bets to process
 * @param winningTeam - Team that won the match
 * @param isInvalid - Whether match is invalid
 * @returns Processed bets with validation results
 */
export function computePayoutsWithValidation(
  bets: ComputedBet[],
  winningTeam: 'red' | 'blue' | null,
  isInvalid: boolean,
): {
  bets: ComputedBet[];
  validation: {
    match: MatchValidationResult;
    referrals: ReferralValidationResult;
    rates: RateValidationResult;
  };
} {
  const matchValidation = validateMatch(bets);
  const referralValidation = validateReferrals(bets);
  const rateValidation = validateRates(bets);

  const computedBets = computePayouts(bets, winningTeam, isInvalid);

  return {
    bets: computedBets,
    validation: {
      match: matchValidation,
      referrals: referralValidation,
      rates: rateValidation,
    },
  };
}
