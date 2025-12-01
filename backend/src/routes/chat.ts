import { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';

import { sseService } from '../services/sseService';

interface ChatMessage {
  wallet: string;
  message: string;
  timestamp: number;
  gif?: string; // Optional GIF path (e.g., '/gifs/hype/pepe-dance.gif')
}

// Simple in-memory store – only to keep a small rolling window and avoid leaks
const messages: ChatMessage[] = [];
const MAX_MESSAGES = 100;

// Per-wallet rate limiting (anti-spam)
const lastMessageByWallet = new Map<string, number>();
const MIN_DELAY_MS = 1000; // 1 second between messages per wallet

// Blocked words (inappropriate content)
const BLOCKED_WORDS = ['nigger', 'nigga'].map((word) => word.toLowerCase());

// URL detection regex
const URL_REGEX =
  /(https?:\/\/[^\s]+|www\.[^\s]+|[a-zA-Z0-9-]+\.[a-zA-Z]{2,}[^\s]*)/gi;

// Valid GIF paths regex - only allow GIFs from our public directory
const VALID_GIF_REGEX =
  /^\/gifs\/(hype|tension|celebration|mockery)\/[a-zA-Z0-9\-_()[\]{}.,]+\.gif$/;

/**
 * Check if message contains blocked words
 */
function containsBlockedWords(message: string): boolean {
  const lowerMessage = message.toLowerCase();
  return BLOCKED_WORDS.some((word) => lowerMessage.includes(word));
}

/**
 * Check if message contains URLs/links
 */
function containsLinks(message: string): boolean {
  return URL_REGEX.test(message);
}

/**
 * Validate message content and GIF
 */
function validateMessage(
  message: string,
  gif?: string,
): { valid: boolean; error?: string } {
  if (containsLinks(message)) {
    return { valid: false, error: 'Links are not allowed in chat.' };
  }

  if (containsBlockedWords(message)) {
    return {
      valid: false,
      error: 'Your message contains inappropriate content.',
    };
  }

  if (gif) {
    if (!VALID_GIF_REGEX.test(gif)) {
      return { valid: false, error: 'Invalid GIF selected.' };
    }
  }

  return { valid: true };
}

export async function chatRoutes(fastify: FastifyInstance) {
  // GET last N messages (for simple history on refresh)
  fastify.get(
    '/chat/messages',
    async (
      _request: FastifyRequest,
      reply: FastifyReply,
    ): Promise<FastifyReply> => {
      try {
        const lastMessages = messages.slice(-10); // last 10 messages

        return reply.send({
          success: true,
          data: lastMessages,
        });
      } catch (error) {
        return reply.status(500).send({
          success: false,
          data: null,
          error: 'Internal server error',
        });
      }
    },
  );

  fastify.post(
    '/chat/send',
    async (
      request: FastifyRequest<{ Body: { message: string; gif?: string } }>,
      reply: FastifyReply,
    ) => {
      try {
        const wallet = request.headers['x-user-wallet'] as string | undefined;
        const { message, gif } = request.body;

        // 1) Wallet required
        if (!wallet) {
          return reply.status(401).send({
            success: false,
            data: null,
            error: 'Missing wallet header. Please connect your wallet.',
          });
        }

        // 2) Basic message validation
        const trimmed = (message || '').trim();

        // Allow GIF-only messages (no text required if GIF is present)
        if (!gif && (!trimmed || trimmed.length < 1 || trimmed.length > 200)) {
          return reply.status(400).send({
            success: false,
            data: null,
            error: 'Message must be between 1 and 200 characters.',
          });
        }

        // If text is provided, validate length (even with GIF)
        if (trimmed && (trimmed.length < 1 || trimmed.length > 200)) {
          return reply.status(400).send({
            success: false,
            data: null,
            error: 'Message must be between 1 and 200 characters.',
          });
        }

        // 3) Content validation (links + blocked words + GIF)
        const validation = validateMessage(trimmed, gif);
        if (!validation.valid) {
          return reply.status(400).send({
            success: false,
            data: null,
            error: validation.error || 'Invalid message content.',
          });
        }

        // 4) Per-wallet rate limiting
        const now = Date.now();
        const last = lastMessageByWallet.get(wallet) ?? 0;
        if (now - last < MIN_DELAY_MS) {
          return reply.status(429).send({
            success: false,
            data: null,
            error: 'You are sending messages too fast. Please wait a moment.',
          });
        }
        lastMessageByWallet.set(wallet, now);

        // 5) Build chat message
        const chatMessage: ChatMessage = {
          wallet,
          message: trimmed,
          timestamp: now,
          gif: gif || undefined,
        };

        messages.push(chatMessage);
        if (messages.length > MAX_MESSAGES) {
          messages.shift();
        }

        // 6) Broadcast to all SSE clients – no history, only new messages
        sseService.broadcast({
          type: 'chat_message',
          data: chatMessage,
        });

        // 7) Respond to sender
        return reply.send({
          success: true,
          data: chatMessage,
        });
      } catch (error) {
        return reply.status(500).send({
          success: false,
          data: null,
          error: 'Internal server error',
        });
      }
    },
  );
}
