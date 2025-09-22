import {
  // BetProtectionResult, // DISABLED: No more protection logic
  ComputedBet,
  MatchValidationResult,
  RateValidationResult,
  ReferralValidationResult,
} from '@/types';

const HOUSE_FEE_RATE = 0.04;
const HOUSE_FEE_RATE_REFERRER = 0.02;
const REFERRAL_FEE_RATE = 0.01;
// const MAX_BETTING_RATIO = 10 // DISABLED: No more protection logic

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

function calculateHouseFee(row: ComputedBet): number {
  const houseRate = row.referrer_address
    ? HOUSE_FEE_RATE_REFERRER
    : HOUSE_FEE_RATE;
  return (row.payout || 0) * houseRate;
}

function applyRefRoyalty(row: ComputedBet): ComputedBet {
  if (row.referrer_address) {
    const refRoyalty = row.initial_amount_bet * REFERRAL_FEE_RATE;
    row.referrer_royalty = refRoyalty;
    row.amount_bet = row.initial_amount_bet - refRoyalty;
  } else {
    row.amount_bet = row.initial_amount_bet;
    row.referrer_royalty = 0;
  }
  return row;
}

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

// DISABLED: No more protection logic
/*
function applyUserProtection(bets: ComputedBet[]): BetProtectionResult {
  const teamTotals: Record<'red' | 'blue', number> = { red: 0, blue: 0 }
  for (const b of bets) teamTotals[b.team] += b.initial_amount_bet

  const totalPool = teamTotals.red + teamTotals.blue
  const originalRatio = Math.max(
    teamTotals.red / teamTotals.blue,
    teamTotals.blue / teamTotals.red,
  )

  if (originalRatio <= MAX_BETTING_RATIO) {
    return {
      bets,
      refunds: [],
      wasProtected: false,
      originalRatio,
      finalRatio: originalRatio,
    }
  }

  const [excessTeam, excessAmount] =
    teamTotals.red > teamTotals.blue
      ? ['red', teamTotals.red]
      : ['blue', teamTotals.blue]

  const otherTeam = excessTeam === 'red' ? 'blue' : 'red'
  const otherAmount = teamTotals[otherTeam]

  const targetExcessAmount = otherAmount * MAX_BETTING_RATIO
  const excessToRefund = excessAmount - targetExcessAmount

  const refunds: RefundInstruction[] = []
  const excessBets = bets.filter((b) => b.team === excessTeam)
  const totalExcessBets = excessBets.reduce(
    (sum, b) => sum + b.initial_amount_bet,
    0,
  )

  for (const bet of excessBets) {
    const refundProportion = bet.initial_amount_bet / totalExcessBets
    const refundAmount = excessToRefund * refundProportion

    if (refundAmount > 0) {
      refunds.push({
        walletAddress: bet.user_address,
        numSOL: refundAmount,
        reason: 'bet_protection',
      })

      bet.initial_amount_bet -= refundAmount
    }
  }

  const newTeamTotals: Record<'red' | 'blue', number> = { red: 0, blue: 0 }
  for (const b of bets) newTeamTotals[b.team] += b.initial_amount_bet

  const finalRatio = Math.max(
    newTeamTotals.red / newTeamTotals.blue,
    newTeamTotals.blue / newTeamTotals.red,
  )

  return {
    bets,
    refunds,
    wasProtected: true,
    originalRatio,
    finalRatio,
  }
}
*/

export function computeBets(
  raw: {
    initial_amount_bet: number;
    team: 'red' | 'blue';
    referrer_address: string | null;
    user_address: string;
    bet_id: string | null;
  }[],
): [ComputedBet[], boolean] {
  if (!raw || raw.length === 0) {
    return [[], false];
  }

  let bets: ComputedBet[] = raw.map((r) => ({
    ...r,
    amount_bet: r.initial_amount_bet,
  }));

  if (!bothTeamsBet(bets)) {
    bets = bets.map((b) => ({ ...b, payout: b.initial_amount_bet }));
    return [bets, true];
  }

  // DISABLED: Commented out to avoid interference with base logic
  // const protectionResult = applyUserProtection(bets)
  // bets = protectionResult.bets

  const totals: Record<'red' | 'blue', number> = { red: 0, blue: 0 };
  for (const b of bets) totals[b.team] += b.initial_amount_bet;

  bets = bets.map((b) => ({
    ...b,
    contribution_rate: b.initial_amount_bet / totals[b.team],
  }));

  bets = bets.map(applyRefRoyalty);

  return [bets, false];
}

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
  // protection?: BetProtectionResult // DISABLED: No more protection logic
} {
  const matchValidation = validateMatch(bets);
  const referralValidation = validateReferrals(bets);
  const rateValidation = validateRates(bets);

  // DISABLED: Commented out to avoid interference with base logic
  // const protectionResult = applyUserProtection(bets)
  // const protectedBets = protectionResult.bets
  const protectedBets = bets;

  const computedBets = computePayouts(protectedBets, winningTeam, isInvalid);

  return {
    bets: computedBets,
    validation: {
      match: matchValidation,
      referrals: referralValidation,
      rates: rateValidation,
    },
    // protection: protectionResult.wasProtected ? protectionResult : undefined, // DISABLED: No more protection logic
  };
}
