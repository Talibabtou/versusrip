import { eq } from 'drizzle-orm';
import { FastifyInstance } from 'fastify';

import { db } from '../config/database';
import { achievements, userAchievements, users } from '../db/schema';

export default async function achievementsRoutes(fastify: FastifyInstance) {
  // Test endpoint
  fastify.get('/achievements/test', async (request, reply) => {
    return { message: 'Achievements route working!' };
  });

  // Récupérer les achievements d'un user avec progrès complet
  fastify.get('/users/:wallet/achievements', async (request, reply) => {
    const { wallet } = request.params as { wallet: string };

    try {
      // 1️⃣ Achievements débloqués
      const unlockedAchievements = await db
        .select({
          id: achievements.id,
          key: achievements.key,
          name: achievements.name,
          unlockedAt: userAchievements.createdAt,
        })
        .from(userAchievements)
        .innerJoin(
          achievements,
          eq(userAchievements.achievementId, achievements.id),
        )
        .innerJoin(users, eq(userAchievements.userId, users.id))
        .where(eq(users.wallet, wallet))
        .orderBy(achievements.sortOrder);

      // 2️⃣ TOUS les achievements disponibles
      const allAchievements = await db
        .select({
          id: achievements.id,
          key: achievements.key,
          name: achievements.name,
          checkType: achievements.checkType,
          checkField: achievements.checkField,
          checkValue: achievements.checkValue,
          checkOperator: achievements.checkOperator,
          sortOrder: achievements.sortOrder,
        })
        .from(achievements)
        .where(eq(achievements.isActive, true))
        .orderBy(achievements.sortOrder);

      // 3️⃣ Stats actuelles du user
      const userStats = await db
        .select({
          nbBet: users.nbBet,
          totalVolume: users.totalVolume,
          totalGain: users.totalGain,
          referralGain: users.referralGain,
          refCount: users.refCount,
          referrerId: users.referrerId,
          refCode: users.refCode,
        })
        .from(users)
        .where(eq(users.wallet, wallet))
        .limit(1);

      if (userStats.length === 0) {
        return { achievements: [] };
      }

      const user = userStats[0];

      // 4️⃣ Calculer le progrès pour chaque achievement
      const achievementsWithProgress = allAchievements.map((achievement) => {
        const unlocked = unlockedAchievements.find(
          (u) => u.id === achievement.id,
        );

        if (unlocked) {
          return {
            ...achievement,
            status: 'unlocked',
            unlockedAt: unlocked.unlockedAt,
            progress: 100,
          };
        }

        // Calculer le progrès selon le type d'achievement
        const progress = calculateAchievementProgress(achievement, user);

        if (progress > 0) {
          return { ...achievement, status: 'in_progress', progress };
        }

        return { ...achievement, status: 'locked', progress: 0 };
      });

      return { achievements: achievementsWithProgress };
    } catch (error) {
      //console.error("Error fetching achievements:", error);
      reply.status(500).send({ error: 'Failed to fetch achievements' });
      return;
    }
  });

  // Fonction pour calculer le progrès d'un achievement
  function calculateAchievementProgress(achievement: any, user: any): number {
    const { checkType, checkField, checkValue, checkOperator } = achievement;

    switch (checkType) {
      case 'user_field':
        const userValue = user[checkField] || 0;
        if (checkOperator === '>=') {
          return Math.min(100, (userValue / checkValue) * 100);
        }
        break;

      case 'bet_count':
        const betProgress = (user.nbBet / checkValue) * 100;
        return Math.min(100, Math.max(0, betProgress));

      case 'volume':
        const volumeProgress = (Number(user.totalVolume) / checkValue) * 100;
        return Math.min(100, Math.max(0, volumeProgress));

      case 'referral_gain':
        const referralProgress = (Number(user.referralGain) / checkValue) * 100;
        return Math.min(100, Math.max(0, referralProgress));

      case 'ref_count':
        const refProgress = (user.refCount / checkValue) * 100;
        return Math.min(100, Math.max(0, refProgress));

      default:
        return 0;
    }

    return 0;
  }
}
