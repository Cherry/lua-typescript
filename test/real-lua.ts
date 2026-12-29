/** Runs programs in the official Lua 5.5, which workers-lua has compiled to WebAssembly. */
/// <reference lib="dom" />
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { LuaVM } from 'workers-lua/runtime';

const wasm = new WebAssembly.Module(readFileSync(fileURLToPath(import.meta.resolve('workers-lua/lua.wasm'))));

// `print` and `io.write` collect what they write, since the originals go straight to the process
const RUN = String.raw`
local lines, tostring, table, select, string = {}, tostring, table, select, string
function print(...)
	local values = table.pack(...)
	for i = 1, values.n do values[i] = tostring(values[i]) end
	lines[#lines + 1] = table.concat(values, "\t") .. "\n"
end
io.write = function(...)
	for i = 1, select("#", ...) do lines[#lines + 1] = string.rep(select(i, ...), 1) end
	return io.stdout
end
assert(load(..., "=line"))()
return table.concat(lines)
`;

/** Each program gets a Lua of its own, so that they cannot see each other's globals. */
export function realLua(source: string): string {
	const load = new LuaVM(wasm).global('load') as (chunk: string, name: string) => (source: string) => string;
	const run = load(RUN, '=harness');
	return run(source)
		// lines are shown as `line 1` here, since there is no file
		.replaceAll(/\bline:(?=\d)/g, 'line ')
		// programs do not see what runs them
		.replaceAll(/\n\tharness:\d+: in main chunk/g, '\n\t[C]: in ?')
		.replace(/\n$/, '');
}
