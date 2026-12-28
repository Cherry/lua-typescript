/**
 * Chess, with all of the rules. Write moves in standard notation, and hover over `Game` to see the board. An illegal
 * move is a type error.
 */
import type { Lua, Screen } from '../src/index.ts';

export type Chess<Moves extends string> = Screen<Lua<`
	-- the square on rank 4 and file 5 is 45, so that a step off the board is nil
	local board = {}
	for file = 1, 8 do
		local piece = ("RNBQKBNR"):sub(file, file)
		board[10 + file], board[20 + file] = piece, "P"
		board[70 + file], board[80 + file] = "p", piece:lower()
		for rank = 30, 60, 10 do board[rank + file] = "." end
	end
	local kings, moved = { white = 15, black = 85 }, {}
	-- whose turn it is, where its pawns go, and the square that a pawn just passed
	local side, other, forward, passed = "white", "black", 10, nil

	local straight, diagonal = { 10, -10, 1, -1 }, { 11, 9, -9, -11 }
	local around = { 10, -10, 1, -1, 11, 9, -9, -11 }
	local steps = { R = straight, B = diagonal, Q = around, K = around, N = { 21, 19, 12, 8, -8, -12, -19, -21 } }

	local pieces = {
		white = { K = "K", Q = "Q", R = "R", B = "B", N = "N", P = "P" },
		black = { K = "k", Q = "q", R = "r", B = "b", N = "n", P = "p" },
	}

	local function belongsTo(player, piece)
		return piece and piece ~= "." and pieces[player][piece:upper()] == piece
	end

	-- the first square in a direction that is not empty
	local function look(square, step)
		repeat square = square + step until board[square] ~= "."
		return square
	end

	local function isAttacked(square, player)
		local enemy = pieces[player]
		for i, step in ipairs(around) do
			local from = square + step
			while board[from] == "." do from = from + step end
			local piece = board[from]
			if piece and (piece == enemy.Q or piece == (i <= 4 and enemy.R or enemy.B) or piece == enemy.K and from == square + step) then return true end
			if board[square + steps.N[i]] == enemy.N then return true end
		end
		local behind = square + (player == "white" and -10 or 10)
		return board[behind - 1] == enemy.P or board[behind + 1] == enemy.P
	end

	-- moves a piece, and takes that back if it was only to see whether the king is safe, or if he is not
	local function move(from, to, forReal)
		local piece, taken, beside = board[from], board[to], nil
		local isKing = from == kings[side]
		if to == passed and piece:upper() == "P" then beside = to - forward end
		board[from], board[to] = ".", piece
		if beside then board[beside] = "." end
		if isKing then kings[side] = to end
		local isSafe = not isAttacked(kings[side], other)
		if not (isSafe and forReal) then
			board[from], board[to] = piece, taken
			if beside then board[beside] = pieces[other].P end
			if isKing then kings[side] = from end
		end
		return isSafe
	end

	local function castle(corner, step)
		local king = kings[side]
		if moved[king] or moved[corner] or look(king, step) ~= corner then return false end
		for square = king, king + 2 * step, step do
			if isAttacked(square, other) then return false end
		end
		board[king + 2 * step], board[king + step] = board[king], board[corner]
		board[king], board[corner] = ".", "."
		kings[side], passed = king + 2 * step, nil
		moved[king] = true
		return true
	end

	local function play(text)
		local home = side == "white" and 10 or 80
		if text == "O-O" then return castle(home + 8, 1) end
		if text == "O-O-O" then return castle(home + 1, -1) end

		local promotion
		local equals = text:find("=", 1, true)
		if equals then
			promotion, text = text:sub(equals + 1), text:sub(1, equals - 1)
			if #promotion ~= 1 or not ("QRBN"):find(promotion, 1, true) then return false end
		end
		local kind = text:sub(1, 1)
		if steps[kind] then text = text:sub(2) else kind = "P" end
		local file, rank = ("abcdefgh"):find(text:sub(-2, -2), 1, true), tonumber(text:sub(-1))
		if #text < 2 or not file or not rank then return false end
		local to = rank * 10 + file
		local target = board[to]
		if not target or belongsTo(side, target) then return false end

		-- what is left says whether it takes something, and which of several pieces it is
		local takes, fromFile, fromRank = false, nil, nil
		for i = 1, #text - 2 do
			local char = text:sub(i, i)
			if char == "x" then
				takes = true
			elseif tonumber(char) then
				fromRank = tonumber(char)
			else
				fromFile = ("abcdefgh"):find(char, 1, true)
				if not fromFile then return false end
			end
		end
		if takes ~= (target ~= "." or kind == "P" and to == passed) then return false end

		local piece, from, passes = pieces[side][kind], nil, nil
		if kind == "P" then
			if (promotion ~= nil) ~= (rank == 1 or rank == 8) then return false end
			from = to - forward
			if takes then
				if not fromFile or (fromFile - file) ~= 1 and (fromFile - file) ~= -1 then return false end
				from = from + fromFile - file
			elseif board[from] == "." and rank == (side == "white" and 4 or 5) then
				from, passes = from - forward, from
			end
			if board[from] ~= piece then return false end
		else
			local slides = kind ~= "N" and kind ~= "K"
			local candidates = {}
			for _, step in ipairs(steps[kind]) do
				local square = slides and look(to, step) or to + step
				if board[square] == piece and (not fromFile or square % 10 == fromFile) and (not fromRank or square // 10 == fromRank) then
					table.insert(candidates, square)
				end
			end
			from = candidates[1]
			if not from then return false end
			-- the others have to be pinned, or it could be any of them
			if #candidates > 1 then
				from = nil
				for _, square in ipairs(candidates) do
					if move(square, to, false) then
						if from then return false end
						from = square
					end
				end
				if not from then return false end
			end
		end
		if not move(from, to, true) then return false end
		if promotion then board[to] = pieces[side][promotion] end
		moved[from], moved[to], passed = true, true, passes
		return true
	end

	local function canMove()
		for rank = 10, 80, 10 do
			for from = rank + 1, rank + 8 do
				local piece = board[from]
				if belongsTo(side, piece) then
					local kind = piece:upper()
					if kind == "P" then
						local to = from + forward
						if board[to] == "." then
							if move(from, to, false) then return true end
							if board[to + forward] == "." and rank == (side == "white" and 20 or 70) and move(from, to + forward, false) then return true end
						end
						for take = to - 1, to + 1, 2 do
							if (belongsTo(other, board[take]) or take == passed) and move(from, take, false) then return true end
						end
					else
						for _, step in ipairs(steps[kind]) do
							local to = from
							repeat
								to = to + step
								local target = board[to]
								if (target == "." or belongsTo(other, target)) and move(from, to, false) then return true end
							until target ~= "." or kind == "N" or kind == "K"
						end
					end
				end
			end
		end
		return false
	end

	local text, start, count, status = ... .. " ", 1, 0, nil
	while start <= #text and not status do
		local stop = text:find(" ", start, true)
		local written = text:sub(start, stop - 1)
		start = stop + 1
		if written ~= "" then
			local last, claim = written:sub(-1), nil
			if last == "+" or last == "#" then
				claim, last = last, written:sub(1, -2)
			else
				last = written
			end
			if play(last) then
				count = count + 1
				side, other, forward = other, side, -forward
				if claim and not isAttacked(kings[side], other) then status = written .. " does not give check" end
			else
				status = "Illegal: " .. count // 2 + 1 .. (side == "white" and ". " or "... ") .. written
			end
		end
	end
	if not status then
		local inCheck = isAttacked(kings[side], other)
		if canMove() then
			status = (side == "white" and "White" or "Black") .. (inCheck and " is in check" or " to move")
		elseif inCheck then
			status = "Checkmate, " .. (side == "white" and "Black" or "White") .. " wins"
		else
			status = "Stalemate"
		end
	end
	print(status)

	local shapes = {
		K = "♔", Q = "♕", R = "♖", B = "♗", N = "♘", P = "♙",
		k = "♚", q = "♛", r = "♜", b = "♝", n = "♞", p = "♟", ["."] = "·",
	}
	for rank = 8, 1, -1 do
		local row = rank .. ""
		for file = 1, 8 do row = row .. " " .. shapes[board[rank * 10 + file]] end
		print(row)
	end
	print("  a b c d e f g h")
`, [Moves]>>;

/** Paul Morphy against the Duke of Brunswick and Count Isouard, at the Paris opera in 1858. */
export type Game = Chess<'e4 e5 Nf3 d6 d4 Bg4 dxe5 Bxf3 Qxf3 dxe5 Bc4 Nf6 Qb3 Qe7 Nc3 c6 Bg5 b5 Nxb5 cxb5 Bxb5+ Nbd7 O-O-O Rd8 Rxd7 Rxd7 Rd1 Qe6 Bxd7+ Nxd7 Qb8+ Nxb8 Rd8#'>;

/** The first line is about the game, and says what is wrong when a move is not legal. */
type Checked<Moves extends string> = Chess<Moves> extends { '01': infer Problem extends `Illegal: ${string}` | `${string} does not give check`; } ? Problem : Moves;
declare function publish<Moves extends string>(moves: Checked<Moves>): void;

publish('e4 e5 Qh5 Nc6 Bc4 Nf6 Qxf7#');
// @ts-expect-error "Illegal: 3. Bxf7"
publish('e4 e5 Nf3 Nc6 Bxf7');
