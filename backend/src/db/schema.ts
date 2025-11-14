import { relations } from 'drizzle-orm';
import {
  boolean,
  integer,
  numeric,
  pgTable,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

// ============================================
// 🏗️ Versus - DRIZZLE SCHEMA
// ============================================
// Schéma Drizzle ORM aligné avec la DB réelle

// ============================================
// 👤 USERS TABLE
// ============================================

export const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  wallet: varchar('wallet', { length: 44 }).notNull().unique(),
  nbBet: integer('nb_bet').default(0),
  totalVolume: numeric('total_volume', { precision: 12, scale: 6 }).default(
    '0',
  ),
  totalPayout: numeric('total_payout', { precision: 12, scale: 6 }).default(
    '0',
  ),
  totalGain: numeric('total_gain', { precision: 12, scale: 6 }).default('0'),

  // Système de référençage
  refCode: varchar('ref_code', { length: 20 }).unique(),
  referralGain: numeric('referral_gain', { precision: 12, scale: 6 }).default(
    '0',
  ),
  referrerId: uuid('referrer_id'), // Foreign key géré via relations
  refCount: integer('ref_count').default(0),

  // Jackpot
  totalJackpot: numeric('total_jackpot', { precision: 12, scale: 6 }).default(
    '0',
  ),

  // Métadonnées
  lastLogin: timestamp('last_login', { withTimezone: true }).defaultNow(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
});

// ============================================
// 🥊 FIGHTERS TABLE
// ============================================

export const fighters = pgTable('fighters', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: varchar('name', { length: 100 }).notNull().unique(),

  // Statistiques
  nbFight: integer('nb_fight').default(0),
  nbBet: integer('nb_bet').default(0),
  win: integer('win').default(0),
  lose: integer('lose').default(0),
  elo: numeric('elo', { precision: 8, scale: 2 }).default('1200.00'),

  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
});

// ============================================
// 🏆 MATCHES TABLE
// ============================================

export const matches = pgTable('matches', {
  id: uuid('id').primaryKey().defaultRandom(),

  // Combattants
  redFighterId: uuid('red_fighter_id')
    .notNull()
    .references(() => fighters.id),
  blueFighterId: uuid('blue_fighter_id')
    .notNull()
    .references(() => fighters.id),
  winnerId: uuid('winner_id').references(() => fighters.id),

  // Volumes et paris
  volRed: numeric('vol_red', { precision: 12, scale: 6 }).default('0'),
  volBlue: numeric('vol_blue', { precision: 12, scale: 6 }).default('0'),
  nbBet: integer('nb_bet').default(0),

  // Jackpot (référence ajoutée après la définition de jackpot)
  jackpotId: uuid('jackpot_id'),

  // Métadonnées
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
});

// ============================================
// 💰 BETS TABLE
// ============================================

export const bets = pgTable('bets', {
  id: uuid('id').primaryKey().defaultRandom(),

  // Relations
  userId: uuid('user_id')
    .notNull()
    .references(() => users.id),
  matchId: uuid('match_id')
    .notNull()
    .references(() => matches.id),
  fighterId: uuid('fighter_id')
    .notNull()
    .references(() => fighters.id),

  // Données de pari
  team: varchar('team', { length: 4 }).notNull(),
  volume: numeric('volume', { precision: 12, scale: 6 }).notNull(),
  payout: numeric('payout', { precision: 12, scale: 6 }).default('0'),

  // Transactions Solana
  txIn: varchar('tx_in', { length: 88 }).notNull(),
  txOut: varchar('tx_out', { length: 88 }),
  invalidMatch: boolean('invalid_match').default(false),

  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
});

// ============================================
// 🏅 ACHIEVEMENTS TABLE
// ============================================

export const achievements = pgTable('achievements', {
  id: uuid('id').primaryKey().defaultRandom(),

  // Identifiants
  key: varchar('key', { length: 50 }).notNull().unique(),
  name: varchar('name', { length: 100 }).notNull(),

  // Conditions de vérification
  checkType: varchar('check_type', { length: 30 }).notNull(),
  checkField: varchar('check_field', { length: 30 }),
  checkValue: numeric('check_value', { precision: 12, scale: 6 }).notNull(),
  checkOperator: varchar('check_operator', { length: 15 }).default('>='),

  // Métadonnées
  sortOrder: integer('sort_order').default(0),
  isActive: boolean('is_active').default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
});

// ============================================
// 🎖️ USER ACHIEVEMENTS TABLE
// ============================================

export const userAchievements = pgTable(
  'user_achievements',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    achievementId: uuid('achievement_id')
      .notNull()
      .references(() => achievements.id, { onDelete: 'cascade' }),

    // Métadonnées
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
  },
  (table) => ({
    pk: {
      name: 'user_achievements_pkey',
      columns: [table.userId, table.achievementId],
    },
  }),
);

// ============================================
// 🎰 JACKPOT TABLE
// ============================================

export const jackpot = pgTable('jackpot', {
  id: uuid('id').primaryKey().defaultRandom(),
  jackpotNumber: integer('jackpot_number').notNull().unique(),
  matchId: uuid('match_id').notNull(),
  amount: numeric('amount', { precision: 12, scale: 6 }).notNull(),
  nbUsers: integer('nb_users').notNull().default(0),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
});

// ============================================
// 🎰 JACKPOT DISTRIBUTIONS TABLE
// ============================================

export const jackpotDistributions = pgTable('jackpot_distributions', {
  id: uuid('id').primaryKey().defaultRandom(),
  jackpotId: uuid('jackpot_id')
    .notNull()
    .references(() => jackpot.id, { onDelete: 'cascade' }),
  jackpotNumber: integer('jackpot_number').notNull(),
  userId: uuid('user_id')
    .notNull()
    .references(() => users.id),
  wallet: varchar('wallet', { length: 44 }).notNull(),
  betAmount: numeric('bet_amount', { precision: 12, scale: 6 }).notNull(),
  amount: numeric('amount', { precision: 12, scale: 6 }).notNull(),
  txOut: varchar('tx_out', { length: 88 }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
});

// ============================================
// 🔗 RELATIONS DRIZZLE
// ============================================

export const usersRelations = relations(users, ({ one, many }) => ({
  referrer: one(users, {
    fields: [users.referrerId],
    references: [users.id],
  }),
  referrals: many(users, { relationName: 'referrals' }),
  bets: many(bets),
  userAchievements: many(userAchievements),
  jackpotDistributions: many(jackpotDistributions),
}));

export const fightersRelations = relations(fighters, ({ many }) => ({
  redMatches: many(matches, { relationName: 'red_fighter' }),
  blueMatches: many(matches, { relationName: 'blue_fighter' }),
  wonMatches: many(matches, { relationName: 'winner' }),
  bets: many(bets),
}));

export const matchesRelations = relations(matches, ({ one, many }) => ({
  redFighter: one(fighters, {
    fields: [matches.redFighterId],
    references: [fighters.id],
    relationName: 'red_fighter',
  }),
  blueFighter: one(fighters, {
    fields: [matches.blueFighterId],
    references: [fighters.id],
    relationName: 'blue_fighter',
  }),
  winner: one(fighters, {
    fields: [matches.winnerId],
    references: [fighters.id],
    relationName: 'winner',
  }),
  bets: many(bets),
  jackpot: one(jackpot, {
    fields: [matches.jackpotId],
    references: [jackpot.id],
  }),
}));

export const betsRelations = relations(bets, ({ one }) => ({
  user: one(users, {
    fields: [bets.userId],
    references: [users.id],
  }),
  match: one(matches, {
    fields: [bets.matchId],
    references: [matches.id],
  }),
  fighter: one(fighters, {
    fields: [bets.fighterId],
    references: [fighters.id],
  }),
}));

export const achievementsRelations = relations(achievements, ({ many }) => ({
  userAchievements: many(userAchievements),
}));

export const userAchievementsRelations = relations(
  userAchievements,
  ({ one }) => ({
    user: one(users, {
      fields: [userAchievements.userId],
      references: [users.id],
    }),
    achievement: one(achievements, {
      fields: [userAchievements.achievementId],
      references: [achievements.id],
    }),
  }),
);

export const jackpotRelations = relations(jackpot, ({ one, many }) => ({
  match: one(matches, {
    fields: [jackpot.matchId],
    references: [matches.id],
  }),
  distributions: many(jackpotDistributions),
}));

export const jackpotDistributionsRelations = relations(
  jackpotDistributions,
  ({ one }) => ({
    jackpot: one(jackpot, {
      fields: [jackpotDistributions.jackpotId],
      references: [jackpot.id],
    }),
    user: one(users, {
      fields: [jackpotDistributions.userId],
      references: [users.id],
    }),
  }),
);
