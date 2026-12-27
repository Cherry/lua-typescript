/** Snake. Steer by adding w, a, s and d to the end of the moves in `Game`, and hover over it to see the board. */
import type { Lua, Screen } from '../src/index.ts';

export type Snake<Moves extends string> = Screen<Lua<`
	local width, height = 10, 8
	local food = { 45, 28, 63, 12, 57, 34, 71, 26 }
	local steps = { w = -width, s = width, a = -1, d = 1 }
	local moves = ...

	-- cells are numbers, and the head of the snake is the last one
	local snake, eaten, over = { 32, 33, 34 }, 0, false
	local function covers(cell)
		for _, part in ipairs(snake) do
			if part == cell then return true end
		end
		return false
	end

	for i = 1, #moves do
		local step = steps[moves:sub(i, i)]
		if step and not over then
			local head = snake[#snake]
			local to = head + step
			local column = (head - 1) % width + 1
			local outside = to < 1 or to > width * height or column == 1 and step == -1 or column == width and step == 1
			if outside or covers(to) then
				over = true
			else
				table.insert(snake, to)
				if to == food[eaten + 1] then
					eaten = eaten + 1
				else
					table.remove(snake, 1)
				end
			end
		end
	end

	local cells = {}
	for cell = 1, width * height do cells[cell] = "··" end
	if food[eaten + 1] then cells[food[eaten + 1]] = "🍎" end
	for _, part in ipairs(snake) do cells[part] = "🟩" end
	cells[snake[#snake]] = over and "💥" or "🟢"
	for row = 0, height - 1 do
		print(table.concat(cells, "", row * width + 1, row * width + width))
	end
	print((over and "Game over! " or "") .. "Score: " .. eaten)
`, [Moves]>>;

export type Game = Snake<'dsaawwdddd'>;
