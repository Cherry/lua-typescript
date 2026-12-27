/** Runs programs in the official Lua 5.4, compiled to WebAssembly. */
import { LuaFactory } from 'wasmoon';

const factory = new LuaFactory();

// `print` and `io.write` collect what they write, since the originals go straight to the process
const SETUP = String.raw`
local lines = {}
function print(...)
	local values = table.pack(...)
	for i = 1, values.n do values[i] = tostring(values[i]) end
	lines[#lines + 1] = table.concat(values, "\t") .. "\n"
end
io.write = function(...)
	for i = 1, select("#", ...) do lines[#lines + 1] = string.rep(select(i, ...), 1) end
end
function collect() return table.concat(lines) end
`;

export async function realLua(source: string): Promise<string> {
	const lua = await factory.createEngine();
	try {
		await lua.doString(SETUP);
		await lua.doString(source);
		const output = await lua.doString('return collect()') as string;
		return output.replace(/\n$/, '');
	} finally {
		lua.global.close();
	}
}
