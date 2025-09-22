import { eq, sql } from 'drizzle-orm';
import { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';

import { db } from '../config/database';
import { users } from '../db/schema';

// ============================================
// 🎯 TYPES ET INTERFACES
// ============================================

interface CreateReferralCodeRequest {
  wallet: string;
  code: string;
}

interface SetReferrerRequest {
  wallet: string;
  referrerCode: string;
}

interface CheckCodeRequest {
  code: string;
}

// ============================================
// 🚀 ROUTE : CRÉER UN CODE DE REFERRAL
// ============================================

async function createReferralCode(
  request: FastifyRequest<{ Body: CreateReferralCodeRequest }>,
  reply: FastifyReply,
) {
  try {
    const { wallet, code } = request.body;

    // 🔐 SÉCURITÉ : Vérifier le wallet header
    const requestWallet = request.headers['x-user-wallet'] as string;
    if (!requestWallet) {
      return reply.status(401).send({
        success: false,
        error: 'Missing wallet header. Please connect your wallet.',
      });
    }

    // 🔐 SÉCURITÉ : Vérifier que l'utilisateur crée un code pour son propre wallet
    if (requestWallet !== wallet) {
      return reply.status(403).send({
        success: false,
        error:
          'Unauthorized. You can only create referral codes for your own wallet.',
      });
    }

    // 1. VALIDATION DU CODE
    if (!code || code.length < 3 || code.length > 20) {
      return reply.status(400).send({
        success: false,
        error: 'Code must be between 3 and 20 characters',
      });
    }

    // Vérifier format alphanumérique
    if (!/^[A-Za-z0-9]+$/.test(code)) {
      return reply.status(400).send({
        success: false,
        error: 'Code must contain only letters and numbers',
      });
    }

    // 2. VÉRIFIER QUE L'USER EXISTE
    const userResult = await db
      .select({ id: users.id, refCode: users.refCode })
      .from(users)
      .where(eq(users.wallet, wallet))
      .limit(1);

    if (userResult.length === 0) {
      return reply.status(404).send({
        success: false,
        error: 'User not found',
      });
    }

    const user = userResult[0];

    // 3. VÉRIFIER QUE L'USER N'A PAS DÉJÀ UN CODE
    if (user.refCode) {
      return reply.status(400).send({
        success: false,
        error: 'User already has a referral code',
      });
    }

    // 4. VÉRIFIER QUE LE CODE N'EST PAS DÉJÀ UTILISÉ
    const existingCodeResult = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.refCode, code))
      .limit(1);

    if (existingCodeResult.length > 0) {
      return reply.status(409).send({
        success: false,
        error: 'Referral code already taken',
      });
    }

    // 6. CRÉER LE CODE DE REFERRAL
    await db.update(users).set({ refCode: code }).where(eq(users.id, user.id));

    //console.log(`✅ [Referral] Code créé: ${code} pour user: ${user.id}`);

    return reply.send({
      success: true,
      data: {
        code,
        message:
          'Referral code created successfully. 0.1 SOL will be deducted from your wallet.',
      },
    });
  } catch (error) {
    console.error('❌ [Referral] Erreur création code:', error);
    return reply.status(500).send({
      success: false,
      error: 'Internal server error',
    });
  }
}

// ============================================
// 🔗 ROUTE : DÉFINIR UN REFERRER
// ============================================

async function setReferrer(
  request: FastifyRequest<{ Body: SetReferrerRequest }>,
  reply: FastifyReply,
) {
  try {
    const { wallet, referrerCode } = request.body;

    // 🔐 SÉCURITÉ : Vérifier le wallet header
    const requestWallet = request.headers['x-user-wallet'] as string;
    if (!requestWallet) {
      return reply.status(401).send({
        success: false,
        error: 'Missing wallet header. Please connect your wallet.',
      });
    }

    // 🔐 SÉCURITÉ : Vérifier que l'utilisateur définit un referrer pour son propre wallet
    if (requestWallet !== wallet) {
      return reply.status(403).send({
        success: false,
        error: 'Unauthorized. You can only set referrer for your own wallet.',
      });
    }

    // 1. VALIDATION DU CODE
    if (!referrerCode || referrerCode.length < 3 || referrerCode.length > 20) {
      return reply.status(400).send({
        success: false,
        error: 'Invalid referral code',
      });
    }

    // 2. VÉRIFIER QUE L'USER EXISTE
    const userResult = await db
      .select({ id: users.id, referrerId: users.referrerId })
      .from(users)
      .where(eq(users.wallet, wallet))
      .limit(1);

    if (userResult.length === 0) {
      return reply.status(404).send({
        success: false,
        error: 'User not found',
      });
    }

    const user = userResult[0];

    // 3. 🆕 SUBTILITÉ : VÉRIFIER QUE L'USER N'A PAS DÉJÀ UN REFERRER
    if (user.referrerId) {
      return reply.status(400).send({
        success: false,
        error: 'User already has a referrer',
      });
    }

    // 4. TROUVER LE REFERRER PAR SON CODE
    const referrerResult = await db
      .select({ id: users.id, wallet: users.wallet })
      .from(users)
      .where(eq(users.refCode, referrerCode))
      .limit(1);

    if (referrerResult.length === 0) {
      return reply.status(404).send({
        success: false,
        error: 'Referral code not found',
      });
    }

    const referrer = referrerResult[0];

    // 5. 🆕 SUBTILITÉ : VÉRIFIER QUE L'USER NE PEUT PAS SE REFERRER LUI-MÊME
    if (referrer.id === user.id) {
      return reply.status(400).send({
        success: false,
        error: 'Cannot refer yourself',
      });
    }

    // 6. 🆕 SUBTILITÉ : VÉRIFIER QU'IL N'Y A PAS DE BOUCLE DE REFERRAL
    // Empêcher A → B → C → A
    let currentReferrerId: string | null = referrer.id;
    let depth = 0;
    const maxDepth = 10; // Limite de profondeur pour éviter les boucles infinies

    while (currentReferrerId && depth < maxDepth) {
      const currentReferrerResult: { referrerId: string | null }[] = await db
        .select({ referrerId: users.referrerId })
        .from(users)
        .where(eq(users.id, currentReferrerId))
        .limit(1);

      if (currentReferrerResult.length === 0) break;

      const currentReferrer: { referrerId: string | null } =
        currentReferrerResult[0];

      // Si on trouve l'user actuel dans la chaîne, c'est une boucle
      if (
        currentReferrer.referrerId &&
        currentReferrer.referrerId === user.id
      ) {
        return reply.status(400).send({
          success: false,
          error: 'Circular referral detected',
        });
      }

      currentReferrerId = currentReferrer.referrerId || null;
      depth++;
    }

    // 7. METTRE À JOUR LA BASE DE DONNÉES
    await db.transaction(async (tx) => {
      // Mettre à jour l'user avec son referrer
      await tx
        .update(users)
        .set({ referrerId: referrer.id })
        .where(eq(users.id, user.id));

      // Incrémenter le compteur de referrals du referrer
      await tx
        .update(users)
        .set({ refCount: sql`${users.refCount} + 1` })
        .where(eq(users.id, referrer.id));

      //console.log(`✅ [Referral] Referrer défini: ${user.id} → ${referrer.id}`);
    });

    // 🆕 VÉRIFIER LES ACHIEVEMENTS DU REFERRER APRÈS L'INCRÉMENTATION
    try {
      const { achievementService } = await import(
        '../services/achievementService'
      );
      const unlockedAchievements =
        await achievementService.checkAndUnlockAchievements(referrer.id);

      if (unlockedAchievements.length > 0) {
        /*console.log(
          `🏆 [Referral] Referrer ${referrer.id} unlocked achievements:`,
          unlockedAchievements
        );*/
      }
    } catch (error) {
      console.error('❌ [Referral] Error checking achievements:', error);
    }

    return reply.send({
      success: true,
      data: {
        referrerId: referrer.id,
        referrerWallet: referrer.wallet,
        message: 'Referrer set successfully. You now enjoy reduced fees!',
      },
    });
  } catch (error) {
    console.error('❌ [Referral] Erreur définition referrer:', error);
    return reply.status(500).send({
      success: false,
      error: 'Internal server error',
    });
  }
}

// ============================================
// 🔍 ROUTE : VÉRIFIER UN CODE DE REFERRAL
// ============================================

async function checkReferralCode(
  request: FastifyRequest<{ Params: CheckCodeRequest }>,
  reply: FastifyReply,
) {
  try {
    const { code } = request.params;
    //console.log(`🔍 [Referral] Vérification code: ${code}`);

    // 1. VALIDATION DU CODE
    if (!code || code.length < 3 || code.length > 20) {
      return reply.status(400).send({
        success: false,
        error: 'Invalid code format',
      });
    }

    // 2. CHERCHER LE CODE DANS LA BASE
    const codeResult = await db
      .select({
        id: users.id,
        wallet: users.wallet,
        refCount: users.refCount,
        referralGain: users.referralGain,
      })
      .from(users)
      .where(eq(users.refCode, code))
      .limit(1);

    if (codeResult.length === 0) {
      return reply.status(404).send({
        success: false,
        error: 'Referral code not found',
      });
    }

    const codeOwner = codeResult[0];

    // 3. 🆕 SUBTILITÉ : RETOURNER DES INFOS UTILES POUR LE FRONTEND
    return reply.send({
      success: true,
      data: {
        code,
        ownerWallet: codeOwner.wallet,
        referralCount: codeOwner.refCount,
        totalEarnings: parseFloat(codeOwner.referralGain?.toString() || '0'),
        message: 'Referral code is valid and available',
      },
    });
  } catch (error) {
    console.error('❌ [Referral] Erreur vérification code:', error);
    return reply.status(500).send({
      success: false,
      error: 'Internal server error',
    });
  }
}

// ============================================
// 🚀 ENREGISTREMENT DES ROUTES
// ============================================

export default async function referralRoutes(fastify: FastifyInstance) {
  // Créer un code de referral (0.1 SOL requis)
  fastify.post('/create-code', createReferralCode);

  // Définir un referrer via un code
  fastify.post('/set-referrer', setReferrer);

  // Vérifier un code de referral
  fastify.get('/check-code/:code', checkReferralCode);
}
