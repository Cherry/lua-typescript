/** The compiler stops at 5 million instantiations for each statement, so long programs go on in the next one. */
import type { Output, Resume, Start } from '../src/index.ts';

type Loaded = Start<`
	local longest, from = 0, 0
	for start = 1, 60 do
		local n, steps = start, 0
		while n ~= 1 do
			if n % 2 == 0 then n = n // 2 else n = 3 * n + 1 end
			steps = steps + 1
		end
		if steps > longest then longest, from = steps, start end
	end
	print("The longest Collatz sequence up to 60 starts at " .. from .. " and takes " .. longest .. " steps")
`>;

type First = Resume<Loaded>;
type Second = Resume<First>;
export type Answer = Output<Resume<Second>>;
