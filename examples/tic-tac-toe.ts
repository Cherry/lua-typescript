/**
 * Tic-tac-toe against the type checker. You are X: add the numbers of the squares you want to `Game`, and hover over it
 * to see what O did.
 */
import type { Lua, Screen } from '../src/index.ts';

export type TicTacToe<Squares extends number[]> = Screen<Lua<`
	local squares = ...
	local board = { "1", "2", "3", "4", "5", "6", "7", "8", "9" }
	local lines = { { 1, 2, 3 }, { 4, 5, 6 }, { 7, 8, 9 }, { 1, 4, 7 }, { 2, 5, 8 }, { 3, 6, 9 }, { 1, 5, 9 }, { 3, 5, 7 } }
	local free = 9

	local function isFree(square)
		return board[square] ~= "X" and board[square] ~= "O"
	end

	-- the free square of a line that the player has the rest of
	local function finish(player)
		for _, line in ipairs(lines) do
			local mine, open = 0, nil
			for _, square in ipairs(line) do
				if board[square] == player then
					mine = mine + 1
				elseif isFree(square) then
					open = square
				end
			end
			if mine == 2 and open then return open end
		end
	end

	local function anyFree()
		for _, square in ipairs({ 5, 1, 3, 7, 9, 2, 4, 6, 8 }) do
			if isFree(square) then return square end
		end
	end

	-- gives true when that ends the game
	local function play(player, square)
		board[square] = player
		free = free - 1
		for _, line in ipairs(lines) do
			if board[line[1]] == player and board[line[2]] == player and board[line[3]] == player then
				print(player .. " wins!")
				return true
			end
		end
		if free == 0 then print("It's a draw") end
		return free == 0
	end

	for _, square in ipairs(squares) do
		if square < 1 or square > 9 or not isFree(square) then
			print("You cannot play " .. square)
			break
		end
		if play("X", square) or play("O", finish("O") or finish("X") or anyFree()) then break end
	end
	for row = 0, 2 do
		print(" " .. table.concat(board, " │ ", row * 3 + 1, row * 3 + 3))
	end
`, [Squares]>>;

export type Game = TicTacToe<[1, 9, 8]>;
