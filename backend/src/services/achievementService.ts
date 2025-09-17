import { eq, inArray } from "drizzle-orm";
import { db } from "../config/database";
import { achievements, userAchievements, users } from "../db/schema";

export class AchievementService {
  // 🆕 Cache pour éviter les vérifications trop fréquentes (5 minutes)
  private achievementCheckCache = new Map<string, number>();
  private readonly CACHE_DURATION = 5 * 60 * 1000; // 5 minutes

  /**
   * Vérifie et débloque les achievements pour un utilisateur
   */
  async checkAndUnlockAchievements(userId: string): Promise<string[]> {
    // 🛡️ Vérifier le cache avant de procéder
    const lastCheck = this.achievementCheckCache.get(userId);
    const now = Date.now();

    if (lastCheck && now - lastCheck < this.CACHE_DURATION) {
      // Moins de 5 minutes depuis le dernier check, skip
      return [];
    }
    try {
      // 1. Récupérer les stats de l'utilisateur
      const userStats = await this.getUserStats(userId);

      // 2. Récupérer tous les achievements actifs
      const activeAchievements = await this.getAllActiveAchievements();

      // 3. Récupérer les achievements déjà débloqués
      const unlockedAchievements = await this.getUnlockedAchievements(userId);

      const newlyUnlocked: string[] = [];

      // 4. Vérifier chaque achievement
      for (const achievement of activeAchievements) {
        // Skip si déjà débloqué
        if (unlockedAchievements.includes(achievement.id)) {
          continue;
        }

        // Calculer le progrès
        const progress = this.calculateAchievementProgress(
          achievement,
          userStats
        );

        // Vérifier si l'achievement est débloqué
        if (progress >= 100) {
          await this.unlockAchievement(userId, achievement.id);
          newlyUnlocked.push(achievement.key);
        }
      }

      // 🆕 Mettre à jour le cache après vérification
      this.achievementCheckCache.set(userId, now);

      return newlyUnlocked;
    } catch (error: any) {
      console.error("❌ Error checking achievements:", error);
      return [];
    }
  }

  /**
   * Vérifie les achievements pour plusieurs utilisateurs en batch (OPTIMISÉ)
   */
  async checkAchievementsForUsers(
    userIds: string[]
  ): Promise<Map<string, string[]>> {
    if (userIds.length === 0) return new Map();

    const results = new Map<string, string[]>();
    console.log(
      `🔍 [ACHIEVEMENT_SERVICE] Checking ${userIds.length} users for achievements`
    );

    try {
      // 🚀 OPTIMISATION 1: Récupérer tous les achievements actifs UNE SEULE FOIS
      const activeAchievements = await this.getAllActiveAchievements();
      console.log(
        `🔍 [ACHIEVEMENT_SERVICE] Found ${activeAchievements.length} active achievements`
      );
      if (activeAchievements.length === 0) return results;

      // 🚀 OPTIMISATION 2: Récupérer toutes les stats utilisateurs en UNE requête
      const allUserStats = await this.getBatchUserStats(userIds);

      // 🚀 OPTIMISATION 3: Récupérer tous les achievements débloqués en UNE requête
      const allUnlockedAchievements = await this.getBatchUnlockedAchievements(
        userIds
      );

      // 🚀 OPTIMISATION 4: Traiter tous les users en batch
      const achievementsToUnlock: Array<{
        userId: string;
        achievementId: string;
      }> = [];

      for (const userId of userIds) {
        const userStats = allUserStats.get(userId);
        const unlockedAchievements = allUnlockedAchievements.get(userId) || [];

        if (!userStats) continue;

        for (const achievement of activeAchievements) {
          // Skip si déjà débloqué
          if (unlockedAchievements.includes(achievement.id)) {
            continue;
          }

          // Calculer le progrès
          const progress = this.calculateAchievementProgress(
            achievement,
            userStats
          );

          // Si débloqué, ajouter à la liste
          if (progress >= 100) {
            console.log(
              `✅ [ACHIEVEMENT_SERVICE] Achievement ${achievement.key} UNLOCKED for user ${userId}`
            );
            achievementsToUnlock.push({
              userId,
              achievementId: achievement.id,
            });
          }
        }
      }

      // 🚀 OPTIMISATION 5: Débloquer tous les achievements en batch
      console.log(
        `🔍 [ACHIEVEMENT_SERVICE] Found ${achievementsToUnlock.length} achievements to unlock`
      );
      if (achievementsToUnlock.length > 0) {
        console.log(
          `🔍 [ACHIEVEMENT_SERVICE] Unlocking achievements:`,
          achievementsToUnlock
        );
        await this.unlockAchievementsBatch(achievementsToUnlock);

        // Organiser les résultats par userId
        for (const { userId, achievementId } of achievementsToUnlock) {
          const achievement = activeAchievements.find(
            (a) => a.id === achievementId
          );
          if (achievement) {
            if (!results.has(userId)) {
              results.set(userId, []);
            }
            results.get(userId)!.push(achievement.key);
          }
        }
      }

      console.log(
        `🔍 [ACHIEVEMENT_SERVICE] Returning results:`,
        Array.from(results.entries())
      );
      return results;
    } catch (error: any) {
      console.error("❌ Error in batch achievement check:", error);
      return results;
    }
  }

  /**
   * Récupère les stats d'un utilisateur
   */
  private async getUserStats(userId: string) {
    const userResult = await db
      .select({
        nbBet: users.nbBet,
        totalVolume: users.totalVolume,
        totalPayout: users.totalPayout,
        totalGain: users.totalGain,
        refCount: users.refCount,
        referralGain: users.referralGain,
      })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    return (
      userResult[0] || {
        nbBet: 0,
        totalVolume: 0,
        totalPayout: 0,
        totalGain: 0,
        refCount: 0,
        referralGain: 0,
      }
    );
  }

  /**
   * 🚀 NOUVEAU: Récupère les stats de plusieurs utilisateurs en UNE requête
   */
  private async getBatchUserStats(
    userIds: string[]
  ): Promise<Map<string, any>> {
    const userResults = await db
      .select({
        id: users.id,
        nbBet: users.nbBet,
        totalVolume: users.totalVolume,
        totalPayout: users.totalPayout,
        totalGain: users.totalGain,
        refCount: users.refCount,
        referralGain: users.referralGain,
        refCode: users.refCode, // ✅ Ajouter pour ref_code_created
        referrerId: users.referrerId, // ✅ Ajouter pour has_referrer
      })
      .from(users)
      .where(inArray(users.id, userIds));

    // Calculer les wins/losses pour chaque utilisateur
    const betWinsLosses = await this.getBatchBetWinsLosses(userIds);

    const statsMap = new Map();
    for (const user of userResults) {
      const winLoss = betWinsLosses.get(user.id) || { wins: 0, losses: 0 };
      statsMap.set(user.id, {
        nbBet: user.nbBet || 0,
        totalVolume: user.totalVolume || 0,
        totalPayout: user.totalPayout || 0,
        totalGain: user.totalGain || 0,
        refCount: user.refCount || 0,
        referralGain: user.referralGain || 0,
        refCode: user.refCode, // ✅ Pour ref_code_created
        referrerId: user.referrerId, // ✅ Pour has_referrer
        betWins: winLoss.wins,
        betLosses: winLoss.losses,
      });
    }

    return statsMap;
  }

  /**
   * 🚀 NOUVEAU: Calcule les wins/losses pour plusieurs utilisateurs en UNE requête
   */
  private async getBatchBetWinsLosses(
    userIds: string[]
  ): Promise<Map<string, { wins: number; losses: number }>> {
    const { bets } = await import("../db/schema");
    const { sql, count, eq, and, gt } = await import("drizzle-orm");

    // Compter les wins (payout > volume et invalidMatch = false) et losses (payout = 0 et invalidMatch = false)
    const results = await db
      .select({
        userId: bets.userId,
        wins: count(
          sql`CASE WHEN ${bets.payout} > ${bets.volume} AND ${bets.invalidMatch} = false THEN 1 END`
        ),
        losses: count(
          sql`CASE WHEN ${bets.payout} = 0 AND ${bets.invalidMatch} = false THEN 1 END`
        ),
      })
      .from(bets)
      .where(inArray(bets.userId, userIds))
      .groupBy(bets.userId);

    const winLossMap = new Map();
    for (const result of results) {
      winLossMap.set(result.userId, {
        wins: Number(result.wins) || 0,
        losses: Number(result.losses) || 0,
      });
    }

    return winLossMap;
  }

  /**
   * 🚀 NOUVEAU: Récupère les achievements débloqués de plusieurs utilisateurs en UNE requête
   */
  private async getBatchUnlockedAchievements(
    userIds: string[]
  ): Promise<Map<string, string[]>> {
    const unlockedResults = await db
      .select({
        userId: userAchievements.userId,
        achievementId: userAchievements.achievementId,
      })
      .from(userAchievements)
      .where(inArray(userAchievements.userId, userIds));

    const unlockedMap = new Map<string, string[]>();
    for (const result of unlockedResults) {
      if (!unlockedMap.has(result.userId)) {
        unlockedMap.set(result.userId, []);
      }
      unlockedMap.get(result.userId)!.push(result.achievementId);
    }

    return unlockedMap;
  }

  /**
   * 🚀 NOUVEAU: Débloque plusieurs achievements en batch
   */
  private async unlockAchievementsBatch(
    achievementsToUnlock: Array<{ userId: string; achievementId: string }>
  ): Promise<void> {
    try {
      const values = achievementsToUnlock.map(({ userId, achievementId }) => ({
        userId,
        achievementId,
      }));

      await db.insert(userAchievements).values(values).onConflictDoNothing(); // Éviter les doublons

      /*console.log(
        `🏆 Batch unlocked ${achievementsToUnlock.length} achievements`
      );*/
    } catch (error: any) {
      console.error(`❌ Error in batch unlock:`, error);
    }
  }

  /**
   * Récupère tous les achievements actifs
   */
  private async getAllActiveAchievements() {
    return await db
      .select()
      .from(achievements)
      .where(eq(achievements.isActive, true))
      .orderBy(achievements.sortOrder);
  }

  /**
   * Récupère les achievements déjà débloqués par un utilisateur
   */
  private async getUnlockedAchievements(userId: string): Promise<string[]> {
    const unlockedResult = await db
      .select({ achievementId: userAchievements.achievementId })
      .from(userAchievements)
      .where(eq(userAchievements.userId, userId));

    return unlockedResult.map((row) => row.achievementId);
  }

  /**
   * Calcule le progrès d'un achievement (0-100)
   */
  private calculateAchievementProgress(
    achievement: any,
    userStats: any
  ): number {
    const { checkType, checkField, checkValue, checkOperator } = achievement;

    let currentValue = 0;

    // Déterminer la valeur actuelle selon le type de check
    switch (checkType) {
      case "USER_FIELD":
      case "user_field":
        // Mapper les noms DB vers les champs JS
        const fieldMapping: { [key: string]: string } = {
          nb_bet: "nbBet",
          total_volume: "totalVolume",
          referral_gain: "referralGain",
          referrer_id: "referrerId",
          ref_code: "refCode",
        };
        const actualField = fieldMapping[checkField] || checkField;
        const fieldValue = userStats[actualField];

        // Gestion spéciale pour IS NOT NULL
        if (checkOperator === "IS NOT NULL") {
          currentValue =
            fieldValue !== null && fieldValue !== undefined && fieldValue !== ""
              ? 1
              : 0;
        } else {
          currentValue = parseFloat(fieldValue?.toString() || "0");
        }
        break;
      case "BET_WINS":
      case "bet_wins":
        // Compter les paris gagnés (payout > 0 et invalidMatch = false)
        currentValue = userStats.betWins || 0;
        break;
      case "BET_LOSSES":
      case "bet_losses":
        // Compter les paris perdus (payout = 0 et invalidMatch = false)
        currentValue = userStats.betLosses || 0;
        break;
      case "REFERRAL_COUNT":
      case "referral_count":
      case "ref_count":
        currentValue = userStats.refCount || 0;
        break;
      case "SPECIAL":
      case "special":
        // Pour les achievements spéciaux, on retourne 0 par défaut
        currentValue = 0;
        break;
      case "bet_count":
        currentValue = userStats.nbBet || 0;
        break;
      case "volume":
        currentValue = parseFloat(userStats.totalVolume?.toString() || "0");
        break;
      case "referral_gain":
        currentValue = parseFloat(userStats.referralGain?.toString() || "0");
        break;
      default:
        console.warn(`⚠️ Unknown achievement check type: ${checkType}`);
        return 0;
    }

    const targetValue = parseFloat(checkValue.toString());

    // Vérifier si la condition est remplie
    let isUnlocked = false;
    switch (checkOperator) {
      case ">=":
        isUnlocked = currentValue >= targetValue;
        break;
      case "=":
        isUnlocked = currentValue === targetValue;
        break;
      case ">":
        isUnlocked = currentValue > targetValue;
        break;
      case "IS NOT NULL":
        isUnlocked = currentValue === 1; // 1 si la valeur existe, 0 sinon
        break;
      default:
        isUnlocked = currentValue >= targetValue;
    }

    if (isUnlocked) {
      return 100;
    }

    // Calculer le pourcentage de progrès
    if (targetValue > 0) {
      return Math.min(100, (currentValue / targetValue) * 100);
    }

    return 0;
  }

  /**
   * Débloque un achievement pour un utilisateur
   */
  private async unlockAchievement(userId: string, achievementId: string) {
    try {
      await db
        .insert(userAchievements)
        .values({
          userId,
          achievementId,
        })
        .onConflictDoNothing(); // Éviter les doublons

      /*console.log(
        `🏆 Achievement ${achievementId} unlocked for user ${userId}`
      );*/
    } catch (error: any) {
      console.error(`❌ Error unlocking achievement ${achievementId}:`, error);
    }
  }
}

export const achievementService = new AchievementService();
