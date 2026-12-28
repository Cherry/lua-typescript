-- Conway's Game of Life: a glider on a board whose edges meet
local size, generations = 8, 4
local board = {}
for i = 1, size * size do board[i] = false end
for _, cell in ipairs({ 2, 11, 17, 18, 19 }) do board[cell] = true end

local function show()
	for y = 0, size - 1 do
		local row = ""
		for x = 1, size do
			row = row .. (board[y * size + x] and "██" or "··")
		end
		print(row)
	end
end

local function neighbours(x, y)
	local count = 0
	for dy = -1, 1 do
		local row = (y + dy) % size * size
		for dx = -1, 1 do
			if board[row + (x + dx) % size + 1] and not (dx == 0 and dy == 0) then
				count = count + 1
			end
		end
	end
	return count
end

show()
for _ = 1, generations do
	local after = {}
	for y = 0, size - 1 do
		for x = 0, size - 1 do
			local count, cell = neighbours(x, y), y * size + x + 1
			after[cell] = count == 3 or count == 2 and board[cell]
		end
	end
	board = after
end
print()
show()
