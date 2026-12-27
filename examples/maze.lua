-- A view of a maze in three dimensions, one ray for each column. Walk by changing the keys: w, a, s and d
local keys = "w"
local map = {
	"##########",
	"#...#....#",
	"#.#.#.##.#",
	"#.#...#..#",
	"#.#####.##",
	"#........#",
	"##########",
}
local x, y, facing = 2, 6, 0
-- the direction and the screen are quarters of a turn, in hundredths
local ahead = { [0] = { 100, 0 }, { 0, 100 }, { -100, 0 }, { 0, -100 } }

local function wall(cx, cy)
	return map[cy]:sub(cx, cx) == "#"
end

for i = 1, #keys do
	local key = keys:sub(i, i)
	if key == "a" then
		facing = (facing + 3) % 4
	elseif key == "d" then
		facing = (facing + 1) % 4
	else
		local sign = key == "w" and 1 or -1
		local nx, ny = x + sign * ahead[facing][1] // 100, y + sign * ahead[facing][2] // 100
		if not wall(nx, ny) then x, y = nx, ny end
	end
end

local width, height = 40, 12
local columns = {}
for column = 1, width // 2 do
	local across = (column * 2 - width // 2 - 1) * 4
	local dx = ahead[facing][1] - ahead[facing][2] * across // 100
	local dy = ahead[facing][2] + ahead[facing][1] * across // 100
	local px, py, steps = x * 100 + 50, y * 100 + 50, 0
	repeat
		px, py, steps = px + dx // 4, py + dy // 4, steps + 1
	until wall(px // 100, py // 100)
	local shade = steps < 6 and "██" or steps < 12 and "▓▓" or steps < 20 and "▒▒" or "░░"
	columns[column] = { math.min(height // 2, height * 2 // steps), shade }
end
for row = 1, height do
	local line = ""
	local distance = row <= height // 2 and height // 2 - row + 1 or row - height // 2
	for _, column in ipairs(columns) do
		line = line .. (distance <= column[1] and column[2] or row > height // 2 and "··" or "  ")
	end
	print(line)
end
