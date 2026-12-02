import { v } from 'convex/values';
import { mutation, query } from './_generated/server';

const access = { key: v.string() };
function role(key: string): 'founder' | 'ceo' {
  const founder = process.env.OFFICE_FOUNDER_KEY;
  const ceo = process.env.OFFICE_CEO_KEY;
  if (!founder || !ceo || founder.length < 32 || ceo.length < 32 || founder === ceo) {
    throw new Error('Office access not configured');
  }
  if (key === founder) return 'founder';
  if (key === ceo) return 'ceo';
  throw new Error('Unauthorized');
}
function bounded(value: string, max: number) {
  const text = value.trim();
  if (!text || text.length > max) throw new Error('Invalid text length');
  return text;
}
export const board = query({
  args: access,
  handler: async (ctx, { key }) => {
    let member: 'founder' | 'ceo';
    try { member = role(key); } catch { return null; }
    const characters = await ctx.db.query('officeCharacters').take(100);
    const tasks = await ctx.db.query('officeTasks').order('desc').take(100);
    const knowledge = await ctx.db.query('officeKnowledge').order('desc').take(100);
    const workers = await ctx.db.query('officeWorkers').take(2);
    return { member, characters, tasks: tasks.map(({ lease, approvedSession, ...task }) => task), knowledge,
      workers: workers.map(({session, ...worker}) => worker) };
  },
});
export const addCharacter = mutation({
  args: { ...access, name: v.string(), role: v.string(), persona: v.string() },
  handler: async (ctx, args) => {
    role(args.key);
    if ((await ctx.db.query('officeCharacters').take(100)).length >= 100) throw new Error('Character limit');
    return await ctx.db.insert('officeCharacters', {
      name: bounded(args.name, 80), role: bounded(args.role, 100), persona: bounded(args.persona, 3000),
    });
  },
});
export const addKnowledge = mutation({
  args: { ...access, text: v.string() },
  handler: async (ctx, args) => {
    await ctx.db.insert('officeKnowledge', { author: role(args.key), text: bounded(args.text, 2000) });
  },
});
export const createTask = mutation({
  args: { ...access, characterId: v.id('officeCharacters'), title: v.string(), prompt: v.string() },
  handler: async (ctx, args) => {
    const owner = role(args.key);
    if (!await ctx.db.get(args.characterId)) throw new Error('Unknown character');
    const pending = await ctx.db.query('officeTasks').withIndex('owner_status', q => q.eq('owner', owner).eq('status','pending')).take(20);
    if (pending.length >= 20) throw new Error('Pending task limit');
    return await ctx.db.insert('officeTasks', {
      owner, characterId: args.characterId, title: bounded(args.title, 160),
      prompt: bounded(args.prompt, 4000), status: 'pending', updatedAt: Date.now(),
    });
  },
});
export const claim = mutation({
  args: { ...access, taskId: v.id('officeTasks'), lease: v.string(), session: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const owner = role(args.key);
    const task = await ctx.db.get(args.taskId);
    if (!task || task.owner !== owner || task.status !== 'pending') throw new Error('Task not available');
    if (args.session) {
      const worker = await ctx.db.query('officeWorkers').withIndex('owner', q => q.eq('owner', owner)).unique();
      if (!worker || worker.session !== args.session || worker.state === 'offline' || Date.now() - worker.lastSeen > 30000 || task.approvedSession !== args.session || !task.approvedAt || Date.now() - task.approvedAt > 600000) throw new Error('Approval expired or worker unavailable');
    }
    const running = await ctx.db.query('officeTasks').withIndex('owner_status', q => q.eq('owner', owner).eq('status','running')).first();
    if (running) throw new Error('Another task is running');
    const character = await ctx.db.get(task.characterId);
    if (!character) throw new Error('Missing character');
    const knowledge = await ctx.db.query('officeKnowledge').order('desc').take(10);
    const recent = (await ctx.db.query('officeTasks').order('desc').take(100))
      .filter(t => t.characterId === task.characterId && t.status === 'completed').slice(0, 5);
    await ctx.db.patch(task._id, { status: 'running', lease: bounded(args.lease, 100), startedAt: Date.now(), updatedAt: Date.now() });
    return { character, prompt: task.prompt, knowledge: knowledge.map(k => k.text), memory: recent.map(t => ({ title: t.title, result: t.result?.slice(0, 1000) })) };
  },
});
export const finish = mutation({
  args: { ...access, taskId: v.id('officeTasks'), lease: v.string(), ok: v.boolean(), result: v.string() },
  handler: async (ctx, args) => {
    const owner = role(args.key);
    const task = await ctx.db.get(args.taskId);
    if (!task || task.owner !== owner || task.status !== 'running' || task.lease !== args.lease) throw new Error('Invalid task lease');
    await ctx.db.patch(task._id, { status: args.ok ? 'completed' : 'failed', result: bounded(args.result, 20000), lease: undefined, updatedAt: Date.now() });
  },
});
export const recover = mutation({
  args: { ...access, taskId: v.id('officeTasks') },
  handler: async (ctx, args) => {
    const owner = role(args.key);
    const task = await ctx.db.get(args.taskId);
    if (!task || task.owner !== owner || task.status !== 'running' || Date.now() - (task.startedAt ?? 0) < 300000) throw new Error('Task cannot be recovered yet');
    await ctx.db.patch(task._id, { status: 'failed', lease: undefined, result: 'Worker interrupted; create a new task to retry.', updatedAt: Date.now() });
  },
});

export const workerPresence = mutation({
  args: { ...access, session: v.string(), model: v.string(), state: v.union(v.literal('idle'), v.literal('busy'), v.literal('offline')) },
  handler: async (ctx, args) => {
    const owner = role(args.key);
    const worker = await ctx.db.query('officeWorkers').withIndex('owner', q => q.eq('owner', owner)).unique();
    if (worker && worker.session !== args.session && worker.state !== 'offline' && Date.now() - worker.lastSeen < 30000) throw new Error('Another worker is active');
    const data = { owner, session: bounded(args.session, 100), model: bounded(args.model, 100), state: args.state, lastSeen: Date.now() };
    if (worker) await ctx.db.patch(worker._id, data); else await ctx.db.insert('officeWorkers', data);
  },
});
export const approve = mutation({
  args: { ...access, taskId: v.id('officeTasks') },
  handler: async (ctx, args) => {
    const owner = role(args.key);
    const task = await ctx.db.get(args.taskId);
    const worker = await ctx.db.query('officeWorkers').withIndex('owner', q => q.eq('owner', owner)).unique();
    if (!task || task.owner !== owner || task.status !== 'pending') throw new Error('Task unavailable');
    if (!worker || worker.state === 'offline' || Date.now() - worker.lastSeen > 30000) throw new Error('Start your local worker first');
    await ctx.db.patch(task._id, {approvedAt: Date.now(), approvedSession: worker.session});
  },
});
export const approvedTasks = query({
  args: { ...access, session: v.string() },
  handler: async (ctx, args) => {
    const owner = role(args.key);
    const worker = await ctx.db.query('officeWorkers').withIndex('owner', q => q.eq('owner', owner)).unique();
    if (!worker || worker.session !== args.session || worker.state === 'offline') return [];
    const tasks = await ctx.db.query('officeTasks').withIndex('owner_status', q => q.eq('owner', owner).eq('status','pending')).take(20);
    return tasks.filter(t => t.approvedSession === args.session && t.approvedAt && Date.now() - t.approvedAt < 600000).map(t => ({_id:t._id,title:t.title}));
  },
});
