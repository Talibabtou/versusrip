import { eq } from 'drizzle-orm';
import { FastifyInstance } from 'fastify';

import { db } from '../config/database';
import { fighters } from '../db/schema';
import { scraperAuth } from '../middleware/serviceAuth';

export async function fightersRoutes(fastify: FastifyInstance) {
  // Vérifier/créer fighter (pour phase "Bets are OPEN") - SÉCURISÉ
  fastify.post(
    '/fighters/check-or-create',
    {
      preHandler: scraperAuth,
    },
    async (request, reply) => {
      const { name } = request.body as { name: string };

      try {
        // Normaliser le nom (remplacer espaces par underscores)
        const normalizedName = name.replace(/ /g, '_');

        // 1. Vérifier si existe avec le nom normalisé
        let [fighter] = await db
          .select()
          .from(fighters)
          .where(eq(fighters.name, normalizedName));

        if (!fighter) {
          // 2. Créer si pas existant
          [fighter] = await db
            .insert(fighters)
            .values({
              name: normalizedName,
            })
            .returning();
          //console.log(`✅ Fighter created: ${fighter.name}`);
        } else {
          //console.log(`✅ Fighter found: ${fighter.name}`);
        }

        return reply.send(fighter);
      } catch (error) {
        console.error('❌ Error in check-or-create:', error);
        return reply.status(500).send({ error: 'Failed to process fighter' });
      }
    },
  );

  // Incrémenter win/lose + nb_fight (pour phase "Winner") - SÉCURISÉ
  fastify.put(
    '/fighters/:id/increment-stats',
    {
      preHandler: scraperAuth,
    },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const { isWinner } = request.body as { isWinner: boolean };

      try {
        // Récupérer le fighter actuel pour avoir les valeurs actuelles
        const [currentFighter] = await db
          .select()
          .from(fighters)
          .where(eq(fighters.id, id));

        if (!currentFighter) {
          return reply.status(404).send({ error: 'Fighter not found' });
        }

        // Incrémenter win/lose + nb_fight
        const [updatedFighter] = await db
          .update(fighters)
          .set({
            win: isWinner ? (currentFighter.win || 0) + 1 : currentFighter.win,
            lose: !isWinner
              ? (currentFighter.lose || 0) + 1
              : currentFighter.lose,
            nbFight: (currentFighter.nbFight || 0) + 1,
          })
          .where(eq(fighters.id, id))
          .returning();

        return reply.send(updatedFighter);
      } catch (error) {
        console.error('❌ Error incrementing stats:', error);
        return reply
          .status(500)
          .send({ error: 'Failed to update fighter stats' });
      }
    },
  );
}
