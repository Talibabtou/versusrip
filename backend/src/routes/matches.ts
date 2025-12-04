import { eq } from 'drizzle-orm';
import { FastifyInstance } from 'fastify';

import { db } from '../config/database';
import { matches } from '../db/schema';
import { scraperAuth } from '../middleware/serviceAuth';
import { autoBettorService } from '../services/autoBettorService';

export async function matchesRoutes(fastify: FastifyInstance) {
  // Créer un match (pour phase "Bets are OPEN") - SÉCURISÉ
  fastify.post(
    '/matches',
    {
      preHandler: scraperAuth,
    },
    async (request, reply) => {
      const { redFighterId, blueFighterId } = request.body as {
        redFighterId: string;
        blueFighterId: string;
      };

      try {
        const [match] = await db
          .insert(matches)
          .values({
            redFighterId,
            blueFighterId,
            // id, createdAt seront automatiques
          })
          .returning();

        // Trigger auto-bettor
        autoBettorService.placeAutoBets(match.id).catch((error) => {
          console.error('Auto-bettor error:', error);
        });

        return reply.send(match);
      } catch (error) {
        console.error('❌ Error creating match:', error);
        return reply.status(500).send({ error: 'Failed to create match' });
      }
    },
  );

  // Mettre à jour le winner (pour phase "Winner") - SÉCURISÉ
  fastify.put(
    '/matches/:id',
    {
      preHandler: scraperAuth,
    },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const { winnerId } = request.body as { winnerId: string };

      try {
        const [match] = await db
          .update(matches)
          .set({ winnerId })
          .where(eq(matches.id, id))
          .returning();

        console.log(`✅ Match updated: ${match.id} - Winner: ${winnerId}`);
        return reply.send(match);
      } catch (error) {
        console.error('❌ Error updating match:', error);
        return reply.status(500).send({ error: 'Failed to update match' });
      }
    },
  );
}
