/** Importing this gives `eval` in ioredis the type of what the script replies. There is nothing in it at runtime. */
import type { ScriptReply } from './redis.ts';
import type { Callback, RedisValue, Result } from 'ioredis';


declare module 'ioredis' {
	interface RedisCommander<Context> {
		eval<Source extends string>(
			script: Source,
			numkeys: number | string,
			...args: [...args: RedisValue[], callback: Callback<ScriptReply<Source>>]
		): Result<ScriptReply<Source>, Context>;
		eval<Source extends string>(script: Source, numkeys: number | string, ...args: RedisValue[]): Result<ScriptReply<Source>, Context>;
	}
}
