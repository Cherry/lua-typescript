/** What Redis scripts reply, checked by the compiler like `types.ts`. Each of these was compared to what Redis itself replies. */
import type { ScriptReply } from '../src/redis.ts';
import type { Redis } from 'ioredis';



type Same<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
type Expect<_ extends true> = never;

export type Conversions = [
	Expect<Same<ScriptReply<'return 1'>, 1>>,
	Expect<Same<ScriptReply<'return "text", 2'>, 'text'>>,
	Expect<Same<ScriptReply<''>, null>>,
	Expect<Same<ScriptReply<'return { true, false, 3.7, "é", nil, 5 }'>, [1, null, number, 'é']>>,
	Expect<Same<ScriptReply<'return { ok = "FINE" }'>, 'FINE'>>,
	Expect<Same<ScriptReply<'return { 1, print, 2 }'>, [1, null, 2]>>,
	Expect<Same<ScriptReply<'return { err = "no" }'>, never>>,
	Expect<Same<ScriptReply<'error("no")'>, never>>,
];

export type Commands = [
	Expect<Same<ScriptReply<'return redis.call("get", KEYS[1])'>, string | null>>,
	Expect<Same<ScriptReply<'return redis.call("SET", KEYS[1], ARGV[1])'>, 'OK'>>,
	Expect<Same<ScriptReply<'return redis.call("SET", KEYS[1], ARGV[1], "NX", "PX", 100)'>, 'OK' | null>>,
	Expect<Same<ScriptReply<'return redis.call("SET", KEYS[1], ARGV[1], "nx", "px", ARGV[2])'>, 'OK' | null>>,
	Expect<Same<ScriptReply<'return redis.call("LPOP", KEYS[1])'>, string | null>>,
	Expect<Same<ScriptReply<'return redis.call("LPOP", KEYS[1], 2)'>, string[] | null>>,
	Expect<Same<ScriptReply<'return redis.call("ZADD", KEYS[1], "INCR", 1, "a")'>, string | null>>,
	Expect<Same<ScriptReply<'local call = redis.call return call("SCAN", 0)[2]'>, string[]>>,
	Expect<Same<ScriptReply<'return redis.call("TYPE", KEYS[1]).ok == "hash"'>, 1 | null>>,
];

export type Branches = [
	Expect<Same<ScriptReply<'if redis.call("GET", KEYS[1]) == ARGV[1] then return redis.call("DEL", KEYS[1]) end return "no"'>, number | 'no'>>,
	Expect<Same<ScriptReply<'local v = redis.call("GET", KEYS[1]) if not v then return 0 end return v'>, string | 0>>,
	Expect<Same<ScriptReply<'local v = redis.call("GET", KEYS[1]) return v and redis.call("TTL", KEYS[1])'>, number | null>>,
	Expect<Same<ScriptReply<'local n = tonumber(ARGV[1]) if n > 5 then return 0 end return n'>, number>>,
	Expect<Same<ScriptReply<'local v = cjson.decode(ARGV[1]) if type(v) == "string" then return v end return 1'>, string | 1>>,
	Expect<Same<ScriptReply<'local v if ARGV[1] then v = "a" else v = 2 end return { v }'>, ['a' | 2]>>,
	Expect<Same<ScriptReply<'if ARGV[1] == "a" then return { 0, "full" } end return { 1, #KEYS }'>, [0, 'full'] | [1, number]>>,
];

export type Tables = [
	Expect<Same<ScriptReply<'local r = {} r[1] = "a" r[#r + 1] = 2 table.insert(r, false) return r'>, ['a', 2, null]>>,
	Expect<Same<ScriptReply<'local r = {} for i, key in ipairs(KEYS) do r[i] = redis.call("GET", key) end return r'>, (string | null)[]>>,
	// an array ends where the first nil is
	Expect<Same<ScriptReply<'return { 1, redis.call("ZRANGE", KEYS[1], 0, 0)[1] }'>, [1] | [1, string]>>,
	// a table for each time around the loop, and all of them stay as they were
	Expect<Same<ScriptReply<'local r = {} for _, key in ipairs(KEYS) do local e = {} e[1] = key e[2] = 5 r[#r + 1] = e end return r'>, [string, 5][]>>,
	Expect<Same<ScriptReply<'local a = { 1 } local b = a b[2] = "x" return a'>, [1, 'x']>>,
];

export type Functions = [
	Expect<Same<ScriptReply<'local function f(x) if x then return x end return 0 end return { f(ARGV[1]), f(nil) }'>, [string | 0, 0]>>,
	// a function with a branch does not lose what its caller was in the middle of
	Expect<Same<ScriptReply<'local r, c = {} local function f(x) if x then return x, 1 end end table.insert(r, ({ f(c) })) return r'>, [[]]>>,
	Expect<Same<ScriptReply<'local function f() return end return { f() }'>, []>>,
	Expect<Same<ScriptReply<'local ok, v = pcall(redis.call, "GET", KEYS[1]) if not ok then return redis.error_reply("no") end return { v }'>, [string | Error | null]>>,
	Expect<Same<ScriptReply<'local v = redis.pcall("GET", KEYS[1]) if type(v) == "table" then return 0 end return v'>, string | 0 | null>>,
	Expect<Same<ScriptReply<'local r = {} for name in string.gmatch(ARGV[1], "%a+") do r[#r + 1] = #name end return r'>, number[]>>,
];

export type Unknown = [
	Expect<Same<ScriptReply<string>, unknown>>,
	Expect<Same<ScriptReply<'return cjson.decode(ARGV[1])'>, unknown>>,
	Expect<Same<ScriptReply<'return redis.call(ARGV[1], KEYS[1])'>, unknown>>,
	Expect<Same<ScriptReply<'redis.setresp(3) return redis.call("HGETALL", KEYS[1])'>, unknown>>,
	Expect<Same<ScriptReply<'local function f(n) if n > 0 then return f(n - 1) end return n end return f(3)'>, unknown>>,
	// a table that is inside of itself
	Expect<Same<ScriptReply<'local t = {} t[1] = t return t'>, [unknown]>>,
];

export type Errors = [
	Expect<Same<ScriptReply<'local x = 1\nreturn x +'>, { error: 'line 2: unexpected symbol near <eof>'; }>>,
	// Lua 5.5 does not allow this, and the 5.1 in Redis does
	Expect<Same<ScriptReply<'for i = 1, 2 do i = 5 end return 1'>, unknown>>,
];

export async function clients(redis: Redis, source: string): Promise<unknown[]> {
	const known: number = await redis.eval('return redis.call("DEL", KEYS[1])', 1, 'key');
	const other: unknown = await redis.eval(source, 0);
	await redis.eval('return "a"', 0, 'argument', (_error, reply?: 'a') => reply);
	// @ts-expect-error -- it can be null
	const wrong: string = await redis.eval('return redis.call("GET", KEYS[1])', 1, 'key');
	return [known, other, wrong];
}
