/** Redis scripts with the type of what they reply, for ioredis and node-redis. */
import { createClient, defineScript } from '@redis/client';
import { Redis, type Result } from 'ioredis';


import type { ScriptReply } from '../src/redis.ts';

/** With ioredis, the import above is all that `eval` needs. */
export async function takeToken(redis: Redis, user: string): Promise<string> {
	const [allowed, remaining] = await redis.eval(`
		local used = redis.call('INCR', KEYS[1])
		if used == 1 then
			redis.call('EXPIRE', KEYS[1], ARGV[2])
		end
		local limit = tonumber(ARGV[1])
		if used > limit then
			return { 0, redis.call('TTL', KEYS[1]) }
		end
		return { 1, limit - used }
	`, 1, `limit:${user}`, 10, 60);
	// [0, number] | [1, number]
	return allowed === 1 ? `${remaining} left` : `try again in ${remaining} seconds`;
}

/** Moves a job to the list of the ones that are being worked on. Its type does not let you forget that the queue can be empty. */
export async function claimJob(redis: Redis): Promise<string> {
	const job = await redis.eval(`
		local id = redis.call('LMOVE', KEYS[1], KEYS[2], 'LEFT', 'RIGHT')
		if not id then
			return nil
		end
		local job = 'job:' .. id
		local attempts = redis.call('HINCRBY', job, 'attempts', 1)
		return { id, attempts, redis.call('HGET', job, 'data') }
	`, 2, 'jobs:waiting', 'jobs:active');
	// [string, number, string | null] | null
	if (!job) {
		return 'nothing to do';
	}
	const [id, attempts, data] = job;
	return `${id}, attempt ${attempts}: ${data ?? 'no data'}`;
}

export async function reserve(redis: Redis, product: string, wanted: number): Promise<string> {
	const [outcome, left] = await redis.eval(`
		local stock = tonumber(redis.call('GET', KEYS[1]) or 0)
		local wanted = tonumber(ARGV[1])
		if stock < wanted then
			return { 'sold out', stock }
		end
		return { 'reserved', redis.call('DECRBY', KEYS[1], wanted) }
	`, 1, `stock:${product}`, wanted);
	// ['reserved', number] | ['sold out', number]
	return outcome === 'reserved' ? `yours, ${left} left` : `only ${left} left`;
}

const release = `
	if redis.call('GET', KEYS[1]) == ARGV[1] then
		return redis.call('DEL', KEYS[1])
	end
	return false
`;

/** Commands that are made with `defineCommand` or the `scripts` option have to be declared, which can use the type too. */
declare module 'ioredis' {
	interface RedisCommander<Context> {
		releaseLock(key: string, token: string): Result<ScriptReply<typeof release>, Context>;
	}
}

export const redis = new Redis({ lazyConnect: true, scripts: { releaseLock: { lua: release, numberOfKeys: 1 } } });

/** node-redis takes the type from `transformReply`. */
export const client = createClient({
	scripts: {
		releaseLock: defineScript({
			SCRIPT: release,
			NUMBER_OF_KEYS: 1,
			parseCommand(parser, key: string, token: string) {
				parser.pushKey(key);
				parser.push(token);
			},
			transformReply: (reply: unknown) => reply as ScriptReply<typeof release>,
		}),
	},
});

export async function releaseBoth(key: string, token: string): Promise<[number | null, number | null]> {
	return [await redis.releaseLock(key, token), await client.releaseLock(key, token)];
}
