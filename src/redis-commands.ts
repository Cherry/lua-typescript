/**
 * What Redis commands reply to a script. Scripts get RESP2 replies unless they ask for something else, so scores are
 * strings and there are no maps. `null` is what Lua sees as `false`.
 */

/** A status, which is a table with an `ok` field in Lua, and a string by the time a client gets it. */
export interface Status<Text extends string = string> { ok: Text; }

type Bit = 0 | 1;
type Bulk = string | null;
type Pair = [string, string];
type Entry = [id: string, fields: string[]];
type OK = Status<'OK'>;

type KeyType = 'none' | 'string' | 'list' | 'set' | 'zset' | 'hash' | 'stream';

/** Commands that always give the same type. */
interface Replies {
	// strings
	APPEND: number;
	DECR: number;
	DECRBY: number;
	GET: Bulk;
	GETDEL: Bulk;
	GETEX: Bulk;
	GETRANGE: string;
	GETSET: Bulk;
	INCR: number;
	INCRBY: number;
	INCRBYFLOAT: string;
	MGET: Bulk[];
	MSET: OK;
	MSETNX: Bit;
	PSETEX: OK;
	SETEX: OK;
	SETNX: Bit;
	SETRANGE: number;
	STRLEN: number;
	SUBSTR: string;
	// keys
	COPY: Bit;
	DEL: number;
	DUMP: Bulk;
	EXISTS: number;
	EXPIRE: Bit;
	EXPIREAT: Bit;
	EXPIRETIME: number;
	KEYS: string[];
	MOVE: Bit;
	PERSIST: Bit;
	PEXPIRE: Bit;
	PEXPIREAT: Bit;
	PEXPIRETIME: number;
	PTTL: number;
	RANDOMKEY: Bulk;
	RENAME: OK;
	RENAMENX: Bit;
	RESTORE: OK;
	SCAN: [cursor: string, keys: string[]];
	TOUCH: number;
	TTL: number;
	TYPE: Status<KeyType>;
	UNLINK: number;
	// bits
	BITCOUNT: number;
	BITFIELD: (number | null)[];
	BITFIELD_RO: number[];
	BITOP: number;
	BITPOS: number;
	GETBIT: Bit;
	SETBIT: Bit;
	// hashes
	HDEL: number;
	HEXISTS: Bit;
	HEXPIRE: number[];
	HEXPIREAT: number[];
	HEXPIRETIME: number[];
	HGET: Bulk;
	HGETALL: string[];
	HGETDEL: Bulk[];
	HGETEX: Bulk[];
	HINCRBY: number;
	HINCRBYFLOAT: string;
	HKEYS: string[];
	HLEN: number;
	HMGET: Bulk[];
	HMSET: OK;
	HPERSIST: number[];
	HPEXPIRE: number[];
	HPEXPIREAT: number[];
	HPEXPIRETIME: number[];
	HPTTL: number[];
	HSCAN: [cursor: string, fields: string[]];
	HSET: number;
	HSETEX: Bit;
	HSETNX: Bit;
	HSTRLEN: number;
	HTTL: number[];
	HVALS: string[];
	// lists
	BLMOVE: Bulk;
	BLMPOP: [key: string, values: string[]] | null;
	BLPOP: Pair | null;
	BRPOP: Pair | null;
	BRPOPLPUSH: Bulk;
	LINDEX: Bulk;
	LINSERT: number;
	LLEN: number;
	LMOVE: Bulk;
	LMPOP: [key: string, values: string[]] | null;
	LPUSH: number;
	LPUSHX: number;
	LRANGE: string[];
	LREM: number;
	LSET: OK;
	LTRIM: OK;
	RPOPLPUSH: Bulk;
	RPUSH: number;
	RPUSHX: number;
	// sets
	SADD: number;
	SCARD: number;
	SDIFF: string[];
	SDIFFSTORE: number;
	SINTER: string[];
	SINTERCARD: number;
	SINTERSTORE: number;
	SISMEMBER: Bit;
	SMEMBERS: string[];
	SMISMEMBER: Bit[];
	SMOVE: Bit;
	SREM: number;
	SSCAN: [cursor: string, members: string[]];
	SUNION: string[];
	SUNIONSTORE: number;
	// sorted sets
	BZMPOP: [key: string, members: Pair[]] | null;
	BZPOPMAX: [key: string, member: string, score: string] | null;
	BZPOPMIN: [key: string, member: string, score: string] | null;
	ZCARD: number;
	ZCOUNT: number;
	ZDIFF: string[];
	ZDIFFSTORE: number;
	ZINCRBY: string;
	ZINTER: string[];
	ZINTERCARD: number;
	ZINTERSTORE: number;
	ZLEXCOUNT: number;
	ZMPOP: [key: string, members: Pair[]] | null;
	ZMSCORE: Bulk[];
	ZPOPMAX: string[];
	ZPOPMIN: string[];
	ZRANGE: string[];
	ZRANGEBYLEX: string[];
	ZRANGEBYSCORE: string[];
	ZRANGESTORE: number;
	ZREM: number;
	ZREMRANGEBYLEX: number;
	ZREMRANGEBYRANK: number;
	ZREMRANGEBYSCORE: number;
	ZREVRANGE: string[];
	ZREVRANGEBYLEX: string[];
	ZREVRANGEBYSCORE: string[];
	ZSCAN: [cursor: string, members: string[]];
	ZSCORE: Bulk;
	ZUNION: string[];
	ZUNIONSTORE: number;
	// streams
	XACK: number;
	XDEL: number;
	XLEN: number;
	XRANGE: Entry[];
	XREAD: [key: string, entries: Entry[]][] | null;
	XREVRANGE: Entry[];
	XTRIM: number;
	// everything else
	DBSIZE: number;
	ECHO: string;
	FLUSHALL: OK;
	FLUSHDB: OK;
	GEOADD: number;
	GEODIST: Bulk;
	GEOHASH: Bulk[];
	GEOPOS: (Pair | null)[];
	GEOSEARCHSTORE: number;
	INFO: string;
	LASTSAVE: number;
	PFADD: Bit;
	PFCOUNT: number;
	PFMERGE: OK;
	PUBLISH: number;
	SELECT: OK;
	SPUBLISH: number;
	TIME: [seconds: string, microseconds: string];
}

/** Commands with an option that changes the reply, as `[without any, with each]`. */
interface OptionReplies {
	GEOSEARCH: [string[], { WITHCOORD: unknown; WITHDIST: unknown; WITHHASH: unknown; }];
	LCS: [string, { LEN: number; IDX: unknown; }];
	LPOS: [number | null, { COUNT: number[]; }];
	SORT: [string[], { STORE: number; GET: Bulk[]; }];
	SORT_RO: [string[], { GET: Bulk[]; }];
	XADD: [string, { NOMKSTREAM: Bulk; }];
	XAUTOCLAIM: [[cursor: string, entries: Entry[], deleted: string[]], { JUSTID: [cursor: string, ids: string[], deleted: string[]]; }];
	XCLAIM: [Entry[], { JUSTID: string[]; }];
	ZADD: [number, { INCR: Bulk; }];
	ZRANK: [number | null, { WITHSCORE: [rank: number, score: string] | null; }];
	ZREVRANK: [number | null, { WITHSCORE: [rank: number, score: string] | null; }];
}

/** Commands that give a list when there is a count after the key, as `[without, with]`. */
interface CountReplies {
	HRANDFIELD: [Bulk, string[]];
	LPOP: [Bulk, string[] | null];
	RPOP: [Bulk, string[] | null];
	SPOP: [Bulk, string[]];
	SRANDMEMBER: [Bulk, string[]];
	ZRANDMEMBER: [Bulk, string[]];
}

/** `GET` decides what the reply is, and the others only whether there can be one without a value. */
type SetReply<Options> =
	'GET' extends Options ? Bulk
		: Extract<Options, 'NX' | 'XX' | 'IFEQ' | 'IFNE' | 'IFDEQ' | 'IFDNE'> extends never ? OK : OK | null;

type OptionReply<Replies, Options> =
	Replies extends [infer Without, infer With]
		? Extract<keyof With, Options> extends infer Given extends keyof With ? [Given] extends [never] ? Without : With[Given] : never
		: never;

/**
 * Only what is written in the script can be an option, since an argument with any value would make every reply possible.
 * This goes through them one by one, because a union with `string` in it does not have the others any more.
 */
type OptionsIn<Arguments> =
	Arguments extends [infer First, ...infer Rest] ? (First extends string ? string extends First ? never : Uppercase<First> : never) | OptionsIn<Rest> : never;

/** An unknown number of arguments, from `unpack`, can have any option in it. */
type IsOpen<Arguments extends unknown[]> = number extends Arguments['length'] ? true : false;

type ReplyTo<Name, Arguments extends unknown[]> =
	Name extends keyof Replies ? Replies[Name]
		: Name extends 'SET' ? IsOpen<Arguments> extends true ? OK | Bulk : SetReply<Arguments extends [unknown, unknown, ...infer Options] ? OptionsIn<Options> : never>
		: Name extends keyof OptionReplies
			? IsOpen<Arguments> extends true ? OptionReplies[Name][0] | OptionReplies[Name][1][keyof OptionReplies[Name][1]] : OptionReply<OptionReplies[Name], OptionsIn<Arguments>>
			: Name extends keyof CountReplies
				? IsOpen<Arguments> extends true ? CountReplies[Name][number] : CountReplies[Name][Arguments extends [unknown, unknown, ...unknown[]] ? 1 : 0]
				: unknown;

/** The reply to a command that a script calls. `unknown` is for commands that are not here, and ones that only have a name when the script runs. */
export type CommandReply<Arguments> =
	Arguments extends [infer Name extends string, ...infer Rest] ? ReplyTo<Uppercase<Name>, Rest> : unknown;
