package com.chess3d.backend;

import com.chess3d.backend.dto.CreateGameRequest;
import com.chess3d.backend.entity.Game;
import com.chess3d.backend.entity.GameMove;
import com.chess3d.backend.repository.GameMoveRepository;
import com.chess3d.backend.repository.GameRepository;
import com.chess3d.backend.service.GameService;
import com.chess3d.backend.dto.UndoMoveRequest;
import static com.chess3d.backend.dto.UndoMoveRequest.Action.*;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class PlayerSessionTests {
    private final GameRepository games = mock(GameRepository.class);
    private final GameMoveRepository moves = mock(GameMoveRepository.class);
    private final GameService service = new GameService(games, moves, mock(com.chess3d.backend.service.Results.class));
    private String white;
    private String black;
    private final List<GameMove> history = new ArrayList<>();

    @BeforeEach
    void startGame() {
        when(games.save(any(Game.class))).thenAnswer(call -> {
            Game game = call.getArgument(0);
            doReturn(Optional.of(game)).when(games).findByIdForUpdate(1L);
            return game;
        });
        white = "Bearer " + service.createGame(new CreateGameRequest("Alice")).token();
        black = "Bearer " + service.joinGame(1L, "Bob").token();
        when(moves.findByGameIdOrderByPlyNumberAsc(1L)).thenReturn(history);
        when(moves.save(any(GameMove.class))).thenAnswer(call -> {
            GameMove move = call.getArgument(0);
            org.springframework.test.util.ReflectionTestUtils.setField(move, "id", history.size() + 1L);
            history.add(move);
            return move;
        });
        doAnswer(call -> history.remove((GameMove) call.getArgument(0)))
                .when(moves).delete(any(GameMove.class));
    }

    @Test
    void rejectsNamesMissingCredentialsAndUnrelatedTokens() {
        var original = games.findByIdForUpdate(1L);
        String other = "Bearer " + service.createGame(new CreateGameRequest("Alice")).token();
        when(games.findByIdForUpdate(1L)).thenReturn(original);
        for (String header : new String[]{null, "Alice", "Bearer Bob", other}) {
            assertEquals(401, assertThrows(ResponseStatusException.class,
                    () -> service.makeMove(1L, header, "e2e4", revision())).getStatusCode().value());
            assertEquals(401, assertThrows(ResponseStatusException.class,
                    () -> service.undoLastMove(1L, header, new UndoMoveRequest(REQUEST, 1L, null))).getStatusCode().value());
        }
        verifyNoInteractions(moves);
    }

    @Test
    void bindsTokensToSeatsAndAllowsAuthenticatedUndo() {
        assertNotEquals(white, black);
        assertEquals(409, assertThrows(ResponseStatusException.class,
                () -> service.makeMove(1L, black, "e2e4", revision())).getStatusCode().value());
        service.makeMove(1L, white, "e2e4", revision());
        service.makeMove(1L, black, "e7e5", revision());
        approvedUndo();
        verify(moves).delete(any(GameMove.class));
    }

    private void approvedUndo() {
        Long id = history.getLast().getId();
        var pending = service.undoLastMove(1L, white, new UndoMoveRequest(REQUEST, id, null));
        service.undoLastMove(1L, black, new UndoMoveRequest(ACCEPT, id, pending.undoRequestId()));
    }

    private long revision() {
        return games.findByIdForUpdate(1L).orElseThrow().getBoardRevision();
    }

    private void play(String... line) {
        for (String move : line) {
            service.makeMove(1L, history.size() % 2 == 0 ? white : black, move, revision());
        }
    }

    @Test
    void thirdOccurrenceEndsGameAndUndoAllowsAnotherLine() {
        Game game = games.findByIdForUpdate(1L).orElseThrow();
        play("g1f3", "g8f6", "f3g1", "f6g8");
        assertEquals("ACTIVE", game.getStatus());
        play("g1f3", "g8f6", "f3g1", "f6g8");
        assertEquals("COMPLETED", game.getStatus());
        assertEquals("DRAW", game.getGameResult());
        assertEquals(409, assertThrows(ResponseStatusException.class,
                () -> play("e2e4")).getStatusCode().value());
        assertEquals(8, history.size());

        approvedUndo();
        assertEquals("ACTIVE", game.getStatus());
        assertNull(game.getGameResult());
        play("e7e5");
        assertEquals("ACTIVE", game.getStatus());
        approvedUndo();
        play("f6g8");
        assertEquals("DRAW", game.getGameResult());
    }

    @Test
    void repetitionCanStartAfterPawnMoves() {
        play("e2e4", "e7e5", "g1f3", "g8f6", "f3g1", "f6g8",
                "g1f3", "g8f6", "f3g1", "f6g8");
        assertEquals("DRAW", games.findByIdForUpdate(1L).orElseThrow().getGameResult());
    }

    @Test
    void legacyGameCannotBeClaimedByName() {
        Game legacy = new Game();
        legacy.setStatus("WAITING");
        legacy.setWhitePlayerName("Alice");
        when(games.findByIdForUpdate(2L)).thenReturn(Optional.of(legacy));
        assertThrows(ResponseStatusException.class, () -> service.joinGame(2L, "Bob"));
    }
}

