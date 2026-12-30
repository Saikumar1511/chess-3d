
package com.chess3d.backend.service;

import com.chess3d.backend.dto.CreateGameRequest;
import com.chess3d.backend.dto.GameResponse;
import com.chess3d.backend.dto.GameSync;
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
import org.springframework.transaction.annotation.Isolation;
import org.springframework.web.server.ResponseStatusException;

import com.chess3d.backend.dto.PlayerSession;
import com.chess3d.backend.dto.UndoMoveRequest;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.LocalDateTime;
import java.util.Base64;
import java.util.List;
import java.util.Optional;

@Service
public class GameService {

    private final GameRepository gameRepository;
    private final GameMoveRepository gameMoveRepository;

    private final Results results;

    @org.springframework.scheduling.annotation.Scheduled(fixedDelay = 3000)
    public void settleTimeouts() {
        gameRepository.overdue(System.currentTimeMillis()).forEach(results::expire);
    }

    private static String playerName(String fallback) {
        String name = AccountSession.current();
        return name == null ? fallback.trim() : name;
    }

    public GameService(
            GameRepository gameRepository,
            GameMoveRepository gameMoveRepository, Results results) {
        this.results = results;

        this.gameRepository = gameRepository;
        this.gameMoveRepository = gameMoveRepository;
    }

    private static final SecureRandom RANDOM = new SecureRandom();

    private static String issueToken() {
        byte[] bytes = new byte[32];
        RANDOM.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    private static byte[] hash(String token) {
        try {
            return MessageDigest.getInstance("SHA-256").digest(token.getBytes(StandardCharsets.UTF_8));
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException(ex);
        }
    }

    private static String requirePlayer(Game game, String authorization) {
        String accountSeat = game.seatOf(AccountSession.current());
        if (accountSeat != null) return accountSeat;
        if (authorization != null && authorization.regionMatches(true, 0, "Bearer ", 0, 7)) {
            byte[] digest = hash(authorization.substring(7));
            if (game.getWhiteAccount() == null && MessageDigest.isEqual(digest, game.getWhiteTokenHash())) return "WHITE";
            if (game.getBlackAccount() == null && MessageDigest.isEqual(digest, game.getBlackTokenHash())) return "BLACK";
        }
        throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "A valid player token is required");
    }

    private static final int INVITE_HOURS = 24;

    private boolean expired(Game game) {
        return "WAITING".equals(game.getStatus()) && game.getCreatedAt() != null
                && !game.getCreatedAt().isAfter(game.getQueueKey() == null
                    ? LocalDateTime.now().minusHours(INVITE_HOURS) : LocalDateTime.now().minusMinutes(2));
    }

    @org.springframework.scheduling.annotation.Scheduled(fixedDelay = 60000)
    @Transactional
    public void expireInvitations() {
        gameRepository.expireInvitations(LocalDateTime.now().minusHours(INVITE_HOURS));
    }

    public PlayerSession createGame(CreateGameRequest request) {
        return createGame(request, null);
    }

    private PlayerSession createGame(CreateGameRequest request, String queueKey) {

        Game game = new Game();

        String invite = request.privateGame() ? issueToken() : null;
        if (invite != null) game.setInviteHash(hash(invite));
        game.setQueueKey(queueKey);
        game.configureClock(request.minutes());
        game.setWhiteAccount(AccountSession.current());
        game.setWhitePlayerName(playerName(request.whitePlayerName()));
        game.setBlackPlayerName(null);
        game.setStatus("WAITING");
        game.setCurrentTurn("WHITE");
        game.setGameResult(null);

        // Initialize the standard chess starting position.
        Board board = new Board();
        game.setCurrentFen(board.getFen());

        String token = issueToken();
        game.setWhiteTokenHash(hash(token));
        Game savedGame = gameRepository.save(game);

        return new PlayerSession(toResponse(savedGame), game.getWhiteAccount() == null ? token : null, invite);
    }

    public List<GameResponse> getAllGames() {

        return gameRepository.findAll()
                .stream()
                .filter(game -> !restricted(game) || game.seatOf(AccountSession.current()) != null)
                .map(this::toResponse)
                .toList();
    }

    public Optional<GameResponse> getGameById(Long id) {

        return gameRepository.findById(id)
                .map(this::toResponse);
    }

    private boolean restricted(Game game) {
        return game.getInviteHash() != null || game.getQueueKey() != null;
    }

    public void requireReadable(Long id, String authorization) {
        Game game = gameRepository.findById(id).orElseThrow(() ->
                new ResponseStatusException(HttpStatus.NOT_FOUND, "Game not found"));
        if (restricted(game)) requirePlayer(game, authorization);
    }

    @Transactional
    public PlayerSession match(CreateGameRequest request, String key) {
        if (request.privateGame() || key == null || !key.matches("[a-f0-9]{32}")) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid search");
        }
        var queue = gameRepository.lockQueue(LocalDateTime.now().minusMinutes(2));
        if (queue.stream().anyMatch(g -> key.equals(g.getQueueKey()))) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "You already have an open search");
        }
        var compatible = queue.stream().filter(g -> g.getMinutes() == request.minutes()
                && !g.getWhitePlayerName().equalsIgnoreCase(playerName(request.whitePlayerName()))).toList();
        if (compatible.isEmpty()) return createGame(request, key);
        Game opponent = compatible.get(RANDOM.nextInt(compatible.size()));
        opponent.setQueueKey(null);
        return claimBlack(opponent, request.whitePlayerName());
    }

    @Transactional
    public PlayerSession joinGame(Long id, String blackPlayerName) {
        return joinGame(id, blackPlayerName, null);
    }

    @Transactional
    public PlayerSession joinGame(Long id, String blackPlayerName, String inviteCode) {

        Game game = gameRepository.findByIdForUpdate(id)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND, "Game not found"));

        if (game.getQueueKey() != null || (game.getInviteHash() != null &&
                (inviteCode == null || !MessageDigest.isEqual(game.getInviteHash(), hash(inviteCode))))) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "A valid invitation link is required");
        }
        return claimBlack(game, blackPlayerName);
    }

    private PlayerSession claimBlack(Game game, String blackPlayerName) {
        blackPlayerName = playerName(blackPlayerName);
        if (expired(game) || "EXPIRED".equals(game.getGameResult())) {
            throw new ResponseStatusException(HttpStatus.GONE, "This invitation has expired");
        }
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

        if (game.getWhiteTokenHash() == null) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Legacy game is read-only");
        }
        String token = issueToken();
        game.setBlackTokenHash(hash(token));
        game.setBlackAccount(AccountSession.current());
        game.setBlackPlayerName(blackPlayerName);
        game.startClock(System.currentTimeMillis());
        game.setStatus("ACTIVE");

        return new PlayerSession(toResponse(gameRepository.save(game)), game.getBlackAccount() == null ? token : null);
    }

    @Transactional
    public ChessMoveResponse makeMove(
            Long gameId,
            String authorization,
            String uciMove, long expectedRevision) {

        // Lock this game row until the transaction finishes.
        Game game = gameRepository.findByIdForUpdate(gameId)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND, "Game not found"));

        if (!"ACTIVE".equals(game.getStatus())) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Game is not active");
        }

        String playerColor = requirePlayer(game, authorization);

        if (game.getBoardRevision() != expectedRevision) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "The board changed. Please try again.");
        }

        long now = System.currentTimeMillis();
        requireTime(game, now);
        // FEN alone loses previous occurrences. Replay the surviving line after undo.
        List<GameMove> history = gameMoveRepository.findByGameIdOrderByPlyNumberAsc(gameId);
        Board board = loadBoard(game, history);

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

        game.clearUndo();
        game.advanceRevision();
        game.settleClock(now);
        game.offer(null, null);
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
        long nextPly = history.size() + 1L;

        GameMove gameMove = new GameMove();
        gameMove.setGame(game);
        gameMove.setPlyNumber(Math.toIntExact(nextPly));
        gameMove.setPlayerColor(movingColor);
        gameMove.setUciMove(storedMove);
        gameMove.setFenAfter(newFen);

        GameMove savedMove = gameMoveRepository.save(gameMove);

        results.record(game);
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

    // Read the game and its move tail from one consistent MySQL snapshot.
    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public GameSync syncGame(Long gameId, Long afterId) {
        Game game = gameRepository.findById(gameId).orElseThrow(() ->
                new ResponseStatusException(HttpStatus.NOT_FOUND, "Game not found"));
        // Undo can replace a move at the same ply. Only reuse a surviving move ID.
        Optional<GameMove> cursor = afterId == null ? Optional.empty()
                : gameMoveRepository.findByGameIdAndId(gameId, afterId);
        List<GameMove> tail = cursor.isPresent()
                ? gameMoveRepository.findByGameIdAndPlyNumberGreaterThanOrderByPlyNumberAsc(
                        gameId, cursor.get().getPlyNumber())
                : gameMoveRepository.findByGameIdOrderByPlyNumberAsc(gameId);
        return new GameSync(toResponse(game), cursor.isEmpty(),
                tail.stream().map(this::toMoveResponse).toList());
    }

    private Board loadBoard(Game game, List<GameMove> history) {
        Board board = new Board();
        for (GameMove previous : history) {
            Move move = new Move(previous.getUciMove(), board.getSideToMove());
            if (!board.doMove(move)) {
                throw new ResponseStatusException(HttpStatus.CONFLICT, "Cannot replay saved moves");
            }
        }

        String savedFen = game.getCurrentFen();
        if (savedFen != null && !savedFen.isBlank() && !savedFen.equals(board.getFen())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Game position and history disagree");
        }
        return board;
    }

    private GameResponse toResponse(Game game) {

        String fen = game.getCurrentFen();
        if (fen == null || fen.isBlank()) {
            // Older games may only have positions on their move records.
            fen = gameMoveRepository.findFirstByGameIdOrderByPlyNumberDesc(game.getId())
                    .map(GameMove::getFenAfter).filter(value -> !value.isBlank())
                    .orElseGet(() -> loadBoard(game,
                            gameMoveRepository.findByGameIdOrderByPlyNumberAsc(game.getId())).getFen());
        }

        boolean expired = expired(game);
        long now = System.currentTimeMillis();
        boolean flagged = game.flagged(now);
        return new GameResponse(
                game.getId(),
                game.getWhitePlayerName(),
                game.getBlackPlayerName(),
                expired || flagged ? "COMPLETED" : game.getStatus(),
                game.getCurrentTurn(),
                game.getCreatedAt(),
                expired ? "EXPIRED" : flagged ? game.getCurrentTurn() + "_TIMEOUT" : game.getGameResult(),
                fen,
                flagged ? null : game.getUndoRequestedBy(),
                game.getUndoRequestId(),
                game.getBoardRevision(),
                game.getMinutes(), game.remaining("WHITE", now), game.remaining("BLACK", now),
                flagged ? null : game.getOfferedBy(), flagged ? null : game.getOfferType(),
                game.getRematchId(), game.isSwapped(), game.getInviteHash() != null, game.getQueueKey() != null,
                game.seatOf(AccountSession.current()), game.getWhiteAccount() != null && game.getBlackAccount() != null,
                game.getRatingChange());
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

    private static void requireTime(Game game, long now) {
        if (game.flagged(now)) throw new ResponseStatusException(HttpStatus.CONFLICT, "Time expired");
    }

    public enum OfferAction { DRAW, REMATCH, SWAP, ACCEPT, DECLINE, CANCEL }

    @Transactional
    public GameResponse offer(Long id, String authorization, OfferAction action, long revision) {
        Game game = gameRepository.findByIdForUpdate(id).orElseThrow(() ->
                new ResponseStatusException(HttpStatus.NOT_FOUND, "Game not found"));
        String player = requirePlayer(game, authorization);
        long now = System.currentTimeMillis();
        if (game.flagged(now)) {
            game.settleClock(now);
            game.setStatus("COMPLETED");
            game.setGameResult(game.getCurrentTurn() + "_TIMEOUT");
            game.offer(null, null);
            game.clearUndo();
        }
        if (game.getBlackPlayerName() == null || game.getRematchId() != null ||
                game.getBoardRevision() != revision || game.getUndoRequestedBy() != null) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Game changed. Refresh the position.");
        }
        String by = game.getOfferedBy();
        switch (action) {
            case DRAW, REMATCH, SWAP -> {
                if (by != null || (action == OfferAction.DRAW) != "ACTIVE".equals(game.getStatus())) {
                    throw new ResponseStatusException(HttpStatus.CONFLICT, "Offer unavailable");
                }
                game.offer(player, action.name());
            }
            case ACCEPT, DECLINE, CANCEL -> {
                if (by == null || (action == OfferAction.CANCEL) != player.equals(by)) {
                    throw new ResponseStatusException(HttpStatus.CONFLICT, "Offer unavailable");
                }
                if (action == OfferAction.ACCEPT) {
                    if ("DRAW".equals(game.getOfferType())) {
                        game.settleClock(now);
                        game.setStatus("COMPLETED");
                        game.setGameResult("AGREED_DRAW");
                    } else {
                        createRematch(game, now);
                    }
                }
                game.offer(null, null);
            }
        }
        results.record(game);
        game.advanceRevision();
        return toResponse(game);
    }

    private void createRematch(Game original, long now) {
        boolean swap = "SWAP".equals(original.getOfferType());
        Game next = new Game();
        next.setWhiteAccount(swap ? original.getBlackAccount() : original.getWhiteAccount());
        next.setBlackAccount(swap ? original.getWhiteAccount() : original.getBlackAccount());
        next.setInviteHash(original.getInviteHash());
        next.setWhitePlayerName(swap ? original.getBlackPlayerName() : original.getWhitePlayerName());
        next.setBlackPlayerName(swap ? original.getWhitePlayerName() : original.getBlackPlayerName());
        next.setWhiteTokenHash(swap ? original.getBlackTokenHash() : original.getWhiteTokenHash());
        next.setBlackTokenHash(swap ? original.getWhiteTokenHash() : original.getBlackTokenHash());
        next.setCurrentFen(new Board().getFen());
        next.setCurrentTurn("WHITE");
        next.setStatus("ACTIVE");
        next.configureClock(original.getMinutes());
        next.startClock(now);
        original.linkRematch(gameRepository.save(next).getId(), swap);
    }

    @Transactional
    public GameResponse finishGame(Long id, String authorization, boolean cancelInvite) {
        Game game = gameRepository.findByIdForUpdate(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Game not found"));
        String player = requirePlayer(game, authorization);
        String expected = cancelInvite ? "WAITING" : "ACTIVE";
        if (!expected.equals(game.getStatus())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "The game status has changed");
        }
        long now = System.currentTimeMillis();
        requireTime(game, now);
        game.settleClock(now);
        game.offer(null, null);
        game.clearUndo();
        game.setStatus("COMPLETED");
        game.setGameResult(cancelInvite ? "CANCELLED" : player + "_RESIGNED");
        results.record(game);
        return toResponse(game);
    }

    @Transactional
    public GameResponse undoLastMove(Long gameId, String authorization, UndoMoveRequest request) {

        // Lock the game so another move cannot be saved during undo.
        Game game = gameRepository.findByIdForUpdate(gameId)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND, "Game not found"));

        String player = requirePlayer(game, authorization);

        long now = System.currentTimeMillis();
        requireTime(game, now);
        if (game.getRatingChange() != null || game.getRematchId() != null || game.getOfferedBy() != null ||
                (game.getMinutes() > 0 && "COMPLETED".equals(game.getStatus())) ||
                "AGREED_DRAW".equals(game.getGameResult()) ||
                "CANCELLED".equals(game.getGameResult()) ||
                (game.getGameResult() != null && game.getGameResult().endsWith("_RESIGNED"))) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "This game has ended");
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

        if (!request.moveId().equals(latestMove.getId())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "The last move has changed");
        }

        String requester = game.getUndoRequestedBy();
        if (request.action() == UndoMoveRequest.Action.REQUEST) {
            if (requester != null) {
                throw new ResponseStatusException(HttpStatus.CONFLICT, "Undo already pending");
            }
            game.requestUndo(player);
            return toResponse(game);
        }

        // A new request for the same move must not inherit an old approval.
        if (requester == null || !game.getUndoRequestId().equals(request.requestId())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Undo request has expired");
        }
        boolean cancel = request.action() == UndoMoveRequest.Action.CANCEL;
        if (cancel != player.equals(requester)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN,
                    "Only the requester can cancel and only the opponent can respond");
        }
        game.clearUndo();
        if (request.action() != UndoMoveRequest.Action.ACCEPT) {
            return toResponse(game);
        }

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
        game.advanceRevision();
        game.settleClock(now);
        game.setCurrentFen(previousFen);
        game.setCurrentTurn(board.getSideToMove().name());
        game.setStatus("ACTIVE");
        game.setGameResult(null);

        gameRepository.save(game);

        return toResponse(game);
    }
}
