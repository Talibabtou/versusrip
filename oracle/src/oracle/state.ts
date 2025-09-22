import {
  BetResolution,
  ComputedBet,
  MatchResult,
  MatchStats,
  MatchTiming,
  // BetProtectionResult, // DISABLED: No more protection logic
  PayoutValidation,
  UnresolvedBet,
} from '@/types';

export class OracleState {
  private _bets: ComputedBet[] | null = null;
  private _invalid = false;
  private _currentPhase: 'open' | 'locked' | 'wins' | null = null;

  private _currentMatch: {
    id?: string;
    redFighter?: string;
    blueFighter?: string;
    redFighterId?: string;
    blueFighterId?: string;
    tier?: string;
    matchType?: string;
  } = {};

  private _blockSlots: [number | null, number | null] = [null, null];
  private _lastProcessedSlot: number | null = null;

  private _matchTiming: MatchTiming | null = null;

  private _matchStats: MatchStats | null = null;

  private _matchResult: MatchResult | null = null;

  // private _betProtection: BetProtectionResult | null = null // DISABLED: No more protection logic
  private _payoutValidation: PayoutValidation | null = null;

  private _transactionHashes: {
    gateOpen?: string;
    gateClose?: string;
    payouts?: Record<string, string>;
    refunds?: Record<string, string>;
  } = {};

  private _errors: Array<{
    timestamp: Date;
    phase: string;
    error: string;
    context?: any;
  }> = [];

  private _unresolvedBets: UnresolvedBet[] = [];
  private _betResolutions: BetResolution[] = [];
  private _lastCleanup: Date = new Date();

  // ===== GETTERS =====
  get bets() {
    return this._bets;
  }
  get invalid() {
    return this._invalid;
  }
  get currentPhase() {
    return this._currentPhase;
  }
  get blockSlots() {
    return this._blockSlots;
  }
  get currentMatch() {
    return this._currentMatch;
  }
  get matchTiming() {
    return this._matchTiming;
  }
  get matchStats() {
    return this._matchStats;
  }
  get matchResult() {
    return this._matchResult;
  }
  // get betProtection() { // DISABLED: No more protection logic
  //   return this._betProtection
  // }
  get payoutValidation() {
    return this._payoutValidation;
  }
  get transactionHashes() {
    return this._transactionHashes;
  }
  get errors() {
    return this._errors;
  }
  get lastProcessedSlot() {
    return this._lastProcessedSlot;
  }

  get unresolvedBets() {
    return this._unresolvedBets;
  }

  get betResolutions() {
    return this._betResolutions;
  }

  get unresolvedBetsCount(): number {
    return this._unresolvedBets.length;
  }

  get totalUnresolvedVolume(): number {
    return this._unresolvedBets.reduce(
      (sum, ub) => sum + ub.bet.initial_amount_bet,
      0,
    );
  }

  getUnresolvedBetsForPhase(
    phase: 'open' | 'locked' | 'wins',
  ): UnresolvedBet[] {
    return this._unresolvedBets.filter((ub) => ub.phase === phase);
  }

  getUnresolvedBetsForUser(userAddress: string): UnresolvedBet[] {
    return this._unresolvedBets.filter(
      (ub) => ub.bet.user_address === userAddress,
    );
  }

  // ===== SETTERS =====
  setBets(bets: ComputedBet[] | null) {
    this._bets = bets;
    this.updateMatchStats();
  }

  setInvalid(invalid: boolean) {
    this._invalid = invalid;
  }

  setCurrentPhase(phase: 'open' | 'locked' | 'wins' | null) {
    this._currentPhase = phase;
    this.updateMatchTiming(phase);
  }

  setBlockSlot(index: 0 | 1, slot: number | null) {
    this._blockSlots[index] = slot;
    this.updateMatchTiming();
  }

  setCurrentMatch(match: Partial<typeof this._currentMatch>) {
    this._currentMatch = { ...this._currentMatch, ...match };
  }

  // setBetProtection(protection: BetProtectionResult | null) { // DISABLED: No more protection logic
  //   this._betProtection = protection
  // }

  setPayoutValidation(validation: PayoutValidation | null) {
    this._payoutValidation = validation;
  }

  setMatchResult(result: Partial<MatchResult>) {
    this._matchResult = { ...this._matchResult, ...result } as MatchResult;
  }

  setTransactionHash(
    type: keyof typeof this._transactionHashes,
    hash: string,
    userAddress?: string,
  ) {
    if (type === 'payouts' || type === 'refunds') {
      if (!this._transactionHashes[type]) {
        this._transactionHashes[type] = {};
      }
      if (userAddress) {
        (this._transactionHashes[type] as Record<string, string>)[userAddress] =
          hash;
      }
    } else {
      this._transactionHashes[type] = hash;
    }
  }

  setLastProcessedSlot(slot: number) {
    this._lastProcessedSlot = slot;
  }

  addError(phase: string, error: string, context?: any) {
    this._errors.push({
      timestamp: new Date(),
      phase,
      error,
      context,
    });
  }

  addUnresolvedBet(
    bet: ComputedBet,
    phase: 'open' | 'locked' | 'wins',
    error?: string,
  ) {
    const existingIndex = this._unresolvedBets.findIndex(
      (ub) =>
        ub.bet.user_address === bet.user_address &&
        ub.bet.initial_amount_bet === bet.initial_amount_bet,
    );

    if (existingIndex >= 0) {
      this._unresolvedBets[existingIndex].retryCount++;
      this._unresolvedBets[existingIndex].lastRetry = new Date();
      this._unresolvedBets[existingIndex].error = error;
    } else {
      this._unresolvedBets.push({
        bet,
        phase,
        timestamp: new Date(),
        retryCount: 0,
        error,
      });
    }
  }

  markBetResolved(betId: string, resolution: Omit<BetResolution, 'timestamp'>) {
    this._unresolvedBets = this._unresolvedBets.filter(
      (ub) => ub.bet.user_address !== resolution.userAddress,
    );

    this._betResolutions.push({
      ...resolution,
      timestamp: new Date(),
    });
  }

  // ===== STATE MANAGEMENT =====
  resetForNewMatch() {
    const unresolvedBets = [...this._unresolvedBets];
    const betResolutions = [...this._betResolutions];
    const errors = [...this._errors];

    this._bets = null;
    this._invalid = false;
    this._currentPhase = 'open';
    this._blockSlots = [null, null];
    this._currentMatch = {};
    this._matchTiming = null;
    this._matchStats = null;
    this._matchResult = null;
    // this._betProtection = null // DISABLED: No more protection logic
    this._payoutValidation = null;
    this._transactionHashes = {};

    this._unresolvedBets = unresolvedBets;
    this._betResolutions = betResolutions;
    this._errors = errors;
    this._lastProcessedSlot = null;
  }

  hasUnresolvedBets(): boolean {
    return this._bets !== null && this._bets.length > 0;
  }

  // ===== COMPUTED PROPERTIES =====
  get isBettingOpen(): boolean {
    return this._currentPhase === 'open';
  }

  get isBettingLocked(): boolean {
    return this._currentPhase === 'locked';
  }

  get isMatchComplete(): boolean {
    return this._currentPhase === 'wins';
  }

  get totalBetVolume(): number {
    return this._matchStats?.totalVolume || 0;
  }

  get bettingRatio(): number {
    if (!this._matchStats) return 1;
    const { redTeamVolume, blueTeamVolume } = this._matchStats;
    if (blueTeamVolume === 0) return Infinity;
    return redTeamVolume / blueTeamVolume;
  }

  get isBettingBalanced(): boolean {
    const ratio = this.bettingRatio;
    return ratio >= 0.1 && ratio <= 10;
  }

  get matchDuration(): number | null {
    if (!this._matchTiming?.startTime || !this._matchTiming?.endTime)
      return null;
    return Math.floor(
      (this._matchTiming.endTime.getTime() -
        this._matchTiming.startTime.getTime()) /
        1000,
    );
  }

  // ===== PRIVATE HELPER METHODS =====
  private updateMatchStats() {
    if (!this._bets || this._bets.length === 0) {
      this._matchStats = null;
      return;
    }

    const stats: MatchStats = {
      totalVolume: 0,
      redTeamVolume: 0,
      blueTeamVolume: 0,
      redTeamBets: 0,
      blueTeamBets: 0,
      referralCount: 0,
      referralVolume: 0,
    };

    for (const bet of this._bets) {
      const amount = bet.initial_amount_bet;
      stats.totalVolume += amount;

      if (bet.team === 'red') {
        stats.redTeamVolume += amount;
        stats.redTeamBets++;
      } else {
        stats.blueTeamVolume += amount;
        stats.blueTeamBets++;
      }

      if (bet.referrer_address) {
        stats.referralCount++;
        stats.referralVolume += amount;
      }
    }

    this._matchStats = stats;
  }

  private updateMatchTiming(phase?: 'open' | 'locked' | 'wins' | null) {
    const now = new Date();

    if (!this._matchTiming) {
      this._matchTiming = {
        startTime: now,
        bettingOpenSlot: this._blockSlots[0] || 0,
        bettingCloseSlot: this._blockSlots[1] || 0,
      };
    }

    if (phase === 'wins') {
      this._matchTiming.endTime = now;
      this._matchTiming.duration = Math.floor(
        (now.getTime() - this._matchTiming.startTime.getTime()) / 1000,
      );
    }
  }

  // ===== SERIALIZATION FOR LOGGING/DEBUGGING =====
  toJSON() {
    return {
      currentPhase: this._currentPhase,
      currentMatch: this._currentMatch,
      matchStats: this._matchStats,
      matchResult: this._matchResult,
      // betProtection: this._betProtection, // DISABLED: No more protection logic
      bettingRatio: this.bettingRatio,
      isBettingBalanced: this.isBettingBalanced,
      matchDuration: this.matchDuration,
      totalBetVolume: this.totalBetVolume,
      betCount: this._bets?.length || 0,
      errors: this._errors.length,
      lastProcessedSlot: this._lastProcessedSlot,
      unresolvedBetsCount: this.unresolvedBetsCount,
      totalUnresolvedVolume: this.totalUnresolvedVolume,
      betResolutionsCount: this._betResolutions.length,
      lastCleanup: this._lastCleanup,
      stuckBetsCount: this._unresolvedBets.filter((ub) => ub.retryCount > 3)
        .length,
    };
  }

  // ===== VALIDATION METHODS =====
  validateState(): string[] {
    const errors: string[] = [];

    if (this._currentPhase === 'locked' && !this._blockSlots[1]) {
      errors.push('Betting locked but no close slot recorded');
    }

    if (this._currentPhase === 'wins' && !this._matchResult?.winner) {
      errors.push('Match complete but no winner recorded');
    }

    if (this._bets && this._bets.length > 0 && !this._matchStats) {
      errors.push('Bets exist but no stats calculated');
    }

    if (this._unresolvedBets.length > 0) {
      const stuckBets = this._unresolvedBets.filter(
        (ub) =>
          ub.retryCount > 3 &&
          Date.now() - ub.lastRetry!.getTime() > 5 * 60 * 1000, // 5 minutes
      );

      if (stuckBets.length > 0) {
        errors.push(`${stuckBets.length} bets are stuck with >3 retries`);
      }
    }

    return errors;
  }

  // ===== CLEANUP METHODS =====
  clearOldErrors(olderThanHours: number = 24) {
    const cutoff = new Date(Date.now() - olderThanHours * 60 * 60 * 1000);
    this._errors = this._errors.filter((error) => error.timestamp > cutoff);
  }

  cleanupOldData() {
    const now = new Date();

    this.clearOldErrors(24);

    const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    this._betResolutions = this._betResolutions.filter(
      (r) => r.timestamp > weekAgo,
    );

    const dayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    this._unresolvedBets = this._unresolvedBets.filter(
      (ub) => ub.timestamp > dayAgo,
    );

    this._lastCleanup = now;
  }
}
