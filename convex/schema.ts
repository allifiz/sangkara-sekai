import { defineSchema, defineTable } from 'convex/server';
import { v } from 'convex/values';
import { agentTables } from './agent/schema';
import { aiTownTables } from './aiTown/schema';
import { conversationId, playerId } from './aiTown/ids';
import { engineTables } from './engine/schema';

export default defineSchema({
  music: defineTable({
    storageId: v.string(),
    type: v.union(v.literal('background'), v.literal('player')),
  }),

  messages: defineTable({
    conversationId,
    messageUuid: v.string(),
    author: playerId,
    text: v.string(),
    worldId: v.optional(v.id('worlds')),
  })
    .index('conversationId', ['worldId', 'conversationId'])
    .index('messageUuid', ['conversationId', 'messageUuid']),

  officeCharacters: defineTable({
    name: v.string(), role: v.string(), persona: v.string(),
  }),
  officeWorkers: defineTable({
    owner: v.union(v.literal('founder'), v.literal('ceo')),
    session: v.string(), model: v.string(), lastSeen: v.number(),
    state: v.union(v.literal('idle'), v.literal('busy'), v.literal('offline')),
  }).index('owner', ['owner']),
  officeTasks: defineTable({
    characterId: v.id('officeCharacters'), title: v.string(), prompt: v.string(),
    owner: v.union(v.literal('founder'), v.literal('ceo')),
    status: v.union(v.literal('pending'), v.literal('running'), v.literal('completed'), v.literal('failed')),
    result: v.optional(v.string()), updatedAt: v.number(),
    approvedAt: v.optional(v.number()), approvedSession: v.optional(v.string()),
    lease: v.optional(v.string()), startedAt: v.optional(v.number()),
  }).index('owner_status', ['owner', 'status']),
  officeKnowledge: defineTable({
    text: v.string(), author: v.union(v.literal('founder'), v.literal('ceo')),
  }),
  ...agentTables,
  ...aiTownTables,
  ...engineTables,
});
