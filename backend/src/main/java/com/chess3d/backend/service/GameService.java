
package com.chess3d.backend.service;

import com.chess3d.backend.dto.CreateGameRequest;
import com.chess3d.backend.dto.GameResponse;
import com.chess3d.backend.dto.ChessMoveResponse;
import com.chess3d.backend.entity.Game;
import com.chess3d.backend.entity.GameMove;
import com.chess3d.backend.repository.GameRepository;
import com.chess3d.backend.repository.GameMoveRepository;

import com.github.bhlangonijr.chesslib.Board;
import com.github.bhlangonijr.chesslib.move.Move;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Optional;

@Service
public class GameService {

    private final GameRepository gameRepository;
    private final GameMoveRepository gameMoveRepository;

    public GameService(
            GameRepository gameRepository,
            GameMoveRepository gameMoveRepository) {

        this.gameRepository = gameRepository;
        this.gameMoveRepository = gameMoveRepository;
    }

    public GameResponse createGame(CreateGameRequest request) {

        Game game = new Game();

        game.setWhitePlayerName(request.whitePlayerName());
        game.setBlackPlayerName(null);
        game.setStatus("WAITING");
        game.setCurrentTurn("WHITE");
        game.setGameResult(null);

        // Initialize the standard chess starting position.
        Board board = new Board();
        game.setCurrentFen(board.getFen());

        Game savedGame = gameRepository.save(game);

        return toResponse(savedGame);
    }

    public List<GameResponse> getAllGames() {

        return gameRepository.findAll()
                .stream()
                .map(this::toResponse)
                .toList();
    }

    public Optional<GameResponse> getGameById(Long id) {

        return gameRepository.findById(id)
                .map(this::toResponse);
    }

    public GameResponse joinGame(Long id, String blackPlayerName) {

        Game game = gameRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND, "Game not found"));

        if (!"WAITING".equals(game.getStatus())
                || game.getBlackPlayerName() != null) {

            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Game is already full or has started");
        }

        if (game.getWhitePlayerName().equalsIgnoreCase(blackPlayerName)) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "White and Black players must be different");
        }

        game.setBlackPlayerName(blackPlayerName);
        game.setStatus("ACTIVE");

        return toResponse(gameRepository.save(game));
    }

    @Transactional
    public ChessMoveResponse makeMove(
            Long gameId,
            String playerName,
            String uciMove) {

        // Lock this game row until the transaction finishes.
        Game game = gameRepository.findByIdForUpdate(gameId)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND, "Game not found"));

        if (!"ACTIVE".equals(game.getStatus())) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Game is not active");
        }

        // Identify the player.
        String playerColor;

        if (game.getWhitePlayerName().equalsIgnoreCase(playerName)) {
            playerColor = "WHITE";
        } else if (game.getBlackPlayerName() != null
                && game.getBlackPlayerName().equalsIgnoreCase(playerName)) {
            playerColor = "BLACK";
        } else {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN,
                    "You are not a player in this game");
        }

        // Restore the board from its saved FEN.
        Board board = loadBoard(game);

        // Check that the saved turn agrees with the chessboard.
        String boardTurn = board.getSideToMove().name();

        if (!boardTurn.equals(game.getCurrentTurn())) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Game turn and board position are inconsistent");
        }

        // Verify that this player is allowed to move now.
        if (!playerColor.equals(boardTurn)) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "It is not your turn");
        }

        // Convert UCI text into a Chesslib Move.
        String normalizedMove = uciMove.toLowerCase();

        Move move;

        try {
            move = new Move(normalizedMove, board.getSideToMove());
        } catch (IllegalArgumentException | IndexOutOfBoundsException ex) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Invalid chess move");
        }

        // Check against Chesslib's actual legal move list.
        if (!board.legalMoves().contains(move)) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Illegal chess move");
        }

        String storedMove = move.toString().toLowerCase();
        String movingColor = boardTurn;

        if (!board.doMove(move)) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Unable to execute chess move");
        }

        // Save the updated board position and next turn.
        String newFen = board.getFen();

        game.setCurrentFen(newFen);
        game.setCurrentTurn(board.getSideToMove().name());

        // Detect checkmate and stalemate.
        if (board.isMated()) {
            game.setStatus("COMPLETED");
            game.setGameResult(movingColor + "_WINS");
        } else if (board.isDraw()) {
            game.setStatus("COMPLETED");
            game.setGameResult("DRAW");
        }

        // Save the move in chronological order.
        long nextPly = gameMoveRepository.countByGameId(gameId) + 1;

        GameMove gameMove = new GameMove();
        gameMove.setGame(game);
        gameMove.setPlyNumber(Math.toIntExact(nextPly));
        gameMove.setPlayerColor(movingColor);
        gameMove.setUciMove(storedMove);
        gameMove.setFenAfter(newFen);

        GameMove savedMove = gameMoveRepository.save(gameMove);

        // Persist the updated game in the same transaction.
        gameRepository.save(game);

        return toMoveResponse(savedMove);
    }

    @Transactional(readOnly = true)
    public List<ChessMoveResponse> getMoveHistory(Long gameId) {

        if (!gameRepository.existsById(gameId)) {
            throw new ResponseStatusException(
                    HttpStatus.NOT_FOUND,
                    "Game not found");
        }

        return gameMoveRepository
                .findByGameIdOrderByPlyNumberAsc(gameId)
                .stream()
                .map(this::toMoveResponse)
                .toList();
    }

    private Board loadBoard(Game game) {

        Board board = new Board();

        if (game.getCurrentFen() != null
                && !game.getCurrentFen().isBlank()) {

            board.loadFromFen(game.getCurrentFen());

        } else {
            // Backward compatibility for games created before FEN storage.
            List<GameMove> previousMoves = gameMoveRepository.findByGameIdOrderByPlyNumberAsc(
                    game.getId());

            if (!previousMoves.isEmpty()) {
                String lastFen = previousMoves
                        .get(previousMoves.size() - 1)
                        .getFenAfter();

                board.loadFromFen(lastFen);
            }
        }

        return board;
    }

    private GameResponse toResponse(Game game) {

        return new GameResponse(
                game.getId(),
                game.getWhitePlayerName(),
                game.getBlackPlayerName(),
                game.getStatus(),
                game.getCurrentTurn(),
                game.getCreatedAt(),
                game.getGameResult(),
                game.getCurrentFen());
    }

    private ChessMoveResponse toMoveResponse(GameMove move) {

        return new ChessMoveResponse(
                move.getId(),
                move.getPlyNumber(),
                move.getPlayerColor(),
                move.getUciMove(),
                move.getFenAfter(),
                move.getCreatedAt());
    }

    @Transactional
    public GameResponse undoLastMove(Long gameId, String playerName) {

        // Lock the game so another move cannot be saved during undo.
        Game game = gameRepository.findByIdForUpdate(gameId)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND, "Game not found"));

        // Only the two players in this game can request undo.
        boolean isWhitePlayer = game.getWhitePlayerName()
                .equalsIgnoreCase(playerName);

        boolean isBlackPlayer = game.getBlackPlayerName() != null
                && game.getBlackPlayerName().equalsIgnoreCase(playerName);

        if (!isWhitePlayer && !isBlackPlayer) {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN,
                    "You are not a player in this game");
        }

        // Retrieve all moves in chronological order.
        List<GameMove> moves = gameMoveRepository.findByGameIdOrderByPlyNumberAsc(gameId);

        if (moves.isEmpty()) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "There are no moves to undo");
        }

        // The final entry is the latest move.
        GameMove latestMove = moves.get(moves.size() - 1);

        // Restore the position before that move.
        String previousFen;

        if (moves.size() > 1) {
            previousFen = moves.get(moves.size() - 2).getFenAfter();
        } else {
            // No previous moves: restore the standard starting position.
            Board startingBoard = new Board();
            previousFen = startingBoard.getFen();
        }

        // Restore the chessboard and determine whose turn it is.
        Board board = new Board();
        board.loadFromFen(previousFen);

        // Delete the latest move from the database.
        gameMoveRepository.delete(latestMove);

        // Restore the game state.
        game.setCurrentFen(previousFen);
        game.setCurrentTurn(board.getSideToMove().name());
        game.setStatus("ACTIVE");
        game.setGameResult(null);

        gameRepository.save(game);

        return toResponse(game);
    }
}
