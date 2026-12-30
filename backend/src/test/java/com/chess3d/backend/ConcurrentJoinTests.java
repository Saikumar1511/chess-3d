package com.chess3d.backend;

import com.chess3d.backend.dto.CreateGameRequest;
import com.chess3d.backend.dto.PlayerSession;
import com.chess3d.backend.dto.UndoMoveRequest;
import static com.chess3d.backend.dto.UndoMoveRequest.Action.*;
import com.chess3d.backend.service.GameService;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import static org.junit.jupiter.api.Assertions.*;
import com.chess3d.backend.service.GameService.OfferAction;

@SpringBootTest(properties = {
        "spring.datasource.url=jdbc:h2:mem:joins;MODE=MySQL;LOCK_TIMEOUT=10000",
        "spring.datasource.username=sa",
        "spring.datasource.password=",
        "spring.jpa.hibernate.ddl-auto=create-drop"
})
class ConcurrentJoinTests {
    @Autowired
    private GameService service;

    @Autowired
    private com.chess3d.backend.repository.GameRepository games;

    @Test
    void privateLinkClaimsOnlyBlackAndPrivateRematchesStayHidden() {
        var host = service.createGame(new CreateGameRequest("Alice", 0, true));
        Long id = host.game().id();
        assertTrue(service.getAllGames().stream().noneMatch(g -> g.id().equals(id)));
        assertThrows(ResponseStatusException.class, () -> service.requireReadable(id, null));
        assertThrows(ResponseStatusException.class, () -> service.joinGame(id, "Bob"));
        assertThrows(ResponseStatusException.class, () -> service.joinGame(id, "Bob", "wrong"));
        var guest = service.joinGame(id, "Bob", host.inviteCode());
        assertNull(guest.inviteCode());
        String black = "Bearer " + guest.token();
        String white = "Bearer " + host.token();
        service.requireReadable(id, black);
        assertThrows(ResponseStatusException.class, () -> service.requireReadable(id, "Bearer " + host.inviteCode()));
        assertThrows(ResponseStatusException.class, () -> service.joinGame(id, "Carol", host.inviteCode()));
        service.finishGame(id, black, false);
        service.offer(id, white, OfferAction.REMATCH, 0);
        Long next = service.offer(id, black, OfferAction.ACCEPT, 1).rematchId();
        assertThrows(ResponseStatusException.class, () -> service.requireReadable(next, null));
        service.requireReadable(next, white);
    }

    @Test
    void matchQueueSeparatesClocksAndForbidsDirectJoins() {
        var first = service.match(new CreateGameRequest("Alice", 3), "a".repeat(32));
        Long id = first.game().id();
        assertThrows(ResponseStatusException.class, () -> service.joinGame(id, "Bob"));
        assertThrows(ResponseStatusException.class, () -> service.match(new CreateGameRequest("X"), "a".repeat(32)));
        var other = service.match(new CreateGameRequest("Carol", 5), "c".repeat(32));
        assertNotEquals(id, other.game().id());
        var second = service.match(new CreateGameRequest("Bob", 3), "b".repeat(32));
        assertEquals(id, second.game().id());
        assertEquals("ACTIVE", second.game().status());
        service.requireReadable(id, null);
        assertThrows(ResponseStatusException.class, () -> service.makeMove(id, null, "e2e4", 0));
        service.makeMove(id, "Bearer " + first.token(), "e2e4", 0);
        service.makeMove(id, "Bearer " + second.token(), "e7e5", 1);
    }

    @Test
    void negotiatedDrawAndSwappedRematchKeepSeatsAndResetClocks() {
        var host = service.createGame(new CreateGameRequest("Alice", 5));
        Long id = host.game().id();
        String white = "Bearer " + host.token();
        String black = "Bearer " + service.joinGame(id, "Bob").token();
        var offer = service.offer(id, white, OfferAction.DRAW, 0);
        assertThrows(ResponseStatusException.class, () -> service.offer(id, white, OfferAction.ACCEPT, 1));
        assertEquals("DRAW", offer.offerType());
        assertEquals("AGREED_DRAW", service.offer(id, black, OfferAction.ACCEPT, 1).gameResult());
        service.offer(id, black, OfferAction.SWAP, 2);
        var result = service.offer(id, white, OfferAction.ACCEPT, 3);
        var next = service.getGameById(result.rematchId()).orElseThrow();
        assertEquals("Bob", next.whitePlayerName());
        assertEquals(300000, next.blackMs());
        service.makeMove(next.id(), black, "e2e4", 0);
        assertThrows(ResponseStatusException.class, () -> service.offer(id, white, OfferAction.ACCEPT, 3));
        assertEquals("COMPLETED", service.getGameById(id).orElseThrow().status());
    }

    @Test
    void clockStartsOnJoinAndRejectsLateMoves() {
        var host = service.createGame(new CreateGameRequest("Alice", 1));
        Long id = host.game().id();
        assertEquals(60000, host.game().whiteMs());
        service.joinGame(id, "Bob");
        var game = games.findById(id).orElseThrow();
        org.springframework.test.util.ReflectionTestUtils.setField(game, "turnStarted", System.currentTimeMillis() - 61000);
        games.save(game);
        var result = service.syncGame(id, null).game();
        assertEquals("WHITE_TIMEOUT", result.gameResult());
        assertEquals(0, result.whiteMs());
        assertThrows(ResponseStatusException.class,
                () -> service.makeMove(id, "Bearer " + host.token(), "e2e4", 0));
    }

    @Test
    void staleMovesFailEvenAfterUndoAndAfterTurnReturns() {
        var host = service.createGame(new CreateGameRequest("Alice"));
        Long id = host.game().id();
        String white = "Bearer " + host.token();
        String black = "Bearer " + service.joinGame(id, "Bob").token();
        var move = service.makeMove(id, white, "e2e4", 0);
        var pending = service.undoLastMove(id, white, new UndoMoveRequest(REQUEST, move.id(), null));
        service.undoLastMove(id, black, new UndoMoveRequest(ACCEPT, move.id(), pending.undoRequestId()));
        assertEquals(HttpStatus.CONFLICT, assertThrows(ResponseStatusException.class,
                () -> service.makeMove(id, white, "e2e4", 0)).getStatusCode());
        service.makeMove(id, white, "e2e4", 2);
        service.makeMove(id, black, "e7e5", 3);
        assertThrows(ResponseStatusException.class, () -> service.makeMove(id, white, "d2d4", 2));
        assertEquals(2, service.getMoveHistory(id).size());
    }

    @Test
    void expiredInvitesRejectJoinsBeforeCleanupAndActiveGamesSurvive() {
        Long id = service.createGame(new CreateGameRequest("Alice")).game().id();
        Long active = service.createGame(new CreateGameRequest("Bob")).game().id();
        service.joinGame(active, "Cat");
        for (Long key : java.util.List.of(id, active)) {
            var game = games.findById(key).orElseThrow();
            org.springframework.test.util.ReflectionTestUtils.setField(game, "createdAt",
                    java.time.LocalDateTime.now().minusHours(25));
            games.save(game);
        }
        assertEquals("EXPIRED", service.getGameById(id).orElseThrow().gameResult());
        assertEquals(HttpStatus.GONE, assertThrows(ResponseStatusException.class,
                () -> service.joinGame(id, "Bob")).getStatusCode());
        service.expireInvitations();
        assertEquals("EXPIRED", games.findById(id).orElseThrow().getGameResult());
        assertEquals("ACTIVE", games.findById(active).orElseThrow().getStatus());
    }

    @Test
    void closingAnInviteCannotResignAndResignationIsFinal() {
        var invite = service.createGame(new CreateGameRequest("Alice"));
        Long first = invite.game().id();
        assertThrows(ResponseStatusException.class, () -> service.finishGame(first, null, true));
        assertEquals("CANCELLED", service.finishGame(first, "Bearer " + invite.token(), true).gameResult());
        assertThrows(ResponseStatusException.class, () -> service.joinGame(first, "Bob"));

        var host = service.createGame(new CreateGameRequest("Alice"));
        Long id = host.game().id();
        String white = "Bearer " + host.token();
        String black = "Bearer " + service.joinGame(id, "Bob").token();
        assertThrows(ResponseStatusException.class, () -> service.finishGame(id, white, true));
        assertThrows(ResponseStatusException.class, () -> service.finishGame(id, null, false));
        var move = service.makeMove(id, white, "e2e4", 0);
        var request = new UndoMoveRequest(REQUEST, move.id(), null);
        service.undoLastMove(id, white, request);
        service.finishGame(id, black, false);
        var result = service.syncGame(id, null).game();
        assertEquals("COMPLETED", result.status());
        assertEquals("BLACK_RESIGNED", result.gameResult());
        assertNull(result.undoRequestedBy());
        assertThrows(ResponseStatusException.class, () -> service.undoLastMove(id, white, request));
        assertThrows(ResponseStatusException.class, () -> service.makeMove(id, black, "e7e5", 1));
    }

    @Test
    void syncRecoversLegacyFenAndResetsReplacedCursor() {
        var creator = service.createGame(new CreateGameRequest("Alice"));
        Long id = creator.game().id();
        String white = "Bearer " + creator.token();
        String black = "Bearer " + service.joinGame(id, "Bob").token();
        var game = games.findById(id).orElseThrow();
        game.setCurrentFen(null);
        games.save(game);
        assertEquals(creator.game().currentFen(), service.syncGame(id, null).game().currentFen());
        var first = service.makeMove(id, white, "e2e4", 0);
        game = games.findById(id).orElseThrow();
        game.setCurrentFen(" ");
        games.save(game);
        assertEquals(first.fenAfter(), service.getGameById(id).orElseThrow().currentFen());
        var idle = service.syncGame(id, first.id());
        assertFalse(idle.reset());
        assertTrue(idle.moves().isEmpty());
        var second = service.makeMove(id, black, "e7e5", 1);
        var delta = service.syncGame(id, first.id());
        assertFalse(delta.reset());
        assertEquals(1, delta.moves().size());
        assertEquals(second.id(), delta.moves().getFirst().id());
        var pending = service.undoLastMove(id, white, new UndoMoveRequest(REQUEST, second.id(), null));
        service.undoLastMove(id, black, new UndoMoveRequest(ACCEPT, second.id(), pending.undoRequestId()));
        var replacement = service.makeMove(id, black, "c7c5", 3);
        var reset = service.syncGame(id, second.id());
        assertTrue(reset.reset());
        assertEquals(2, reset.moves().size());
        assertEquals(replacement.id(), reset.moves().getLast().id());
    }

    @Test
    void onlyOpponentCanApproveCurrentRequestForLatestMove() {
        var creator = service.createGame(new CreateGameRequest("Alice"));
        Long id = creator.game().id();
        String white = "Bearer " + creator.token();
        String black = "Bearer " + service.joinGame(id, "Bob").token();
        Long move = service.makeMove(id, white, "e2e4", 0).id();
        var request = new UndoMoveRequest(REQUEST, move, null);
        var pending = service.undoLastMove(id, black, request);
        assertEquals("BLACK", service.getGameById(id).orElseThrow().undoRequestedBy());
        assertEquals(1, service.getMoveHistory(id).size());
        var accept = new UndoMoveRequest(ACCEPT, move, pending.undoRequestId());
        assertEquals(HttpStatus.FORBIDDEN, assertThrows(ResponseStatusException.class,
                () -> service.undoLastMove(id, black, accept)).getStatusCode());
        assertEquals(HttpStatus.CONFLICT, assertThrows(ResponseStatusException.class,
                () -> service.undoLastMove(id, white, request)).getStatusCode());
        service.undoLastMove(id, white, new UndoMoveRequest(DECLINE, move, pending.undoRequestId()));
        assertEquals(1, service.getMoveHistory(id).size());

        var next = service.undoLastMove(id, black, request);
        assertEquals(HttpStatus.CONFLICT, assertThrows(ResponseStatusException.class,
                () -> service.undoLastMove(id, white, accept)).getStatusCode());
        service.undoLastMove(id, black, new UndoMoveRequest(CANCEL, move, next.undoRequestId()));
        var last = service.undoLastMove(id, black, request);
        service.makeMove(id, black, "e7e5", 1);
        assertNull(service.getGameById(id).orElseThrow().undoRequestId());
        assertEquals(HttpStatus.CONFLICT, assertThrows(ResponseStatusException.class,
                () -> service.undoLastMove(id, white,
                        new UndoMoveRequest(ACCEPT, move, last.undoRequestId()))).getStatusCode());
        assertEquals(2, service.getMoveHistory(id).size());
    }

    @Test
    void simultaneousDuplicateMovesOnlyCommitOnce() throws Exception {
        var host = service.createGame(new CreateGameRequest("Alice"));
        Long id = host.game().id();
        service.joinGame(id, "Bob");
        var start = new CyclicBarrier(2);
        java.util.concurrent.Callable<Boolean> play = () -> {
            start.await(10, TimeUnit.SECONDS);
            try {
                service.makeMove(id, "Bearer " + host.token(), "e2e4", 0);
                return true;
            } catch (ResponseStatusException ex) {
                assertEquals(HttpStatus.CONFLICT, ex.getStatusCode());
                return false;
            }
        };
        try (var pool = Executors.newFixedThreadPool(2)) {
            var first = pool.submit(play);
            var second = pool.submit(play);
            assertNotEquals(first.get(20, TimeUnit.SECONDS), second.get(20, TimeUnit.SECONDS));
        }
        assertEquals(1, service.getMoveHistory(id).size());
    }

    private PlayerSession claim(Long id, String name, CyclicBarrier start) throws Exception {
        start.await(10, TimeUnit.SECONDS);
        try {
            return service.joinGame(id, name);
        } catch (ResponseStatusException ex) {
            assertEquals(HttpStatus.CONFLICT, ex.getStatusCode());
            return null;
        }
    }

    @Test
    void onlyOneConcurrentJoinClaimsBlack() throws Exception {
        var white = service.createGame(new CreateGameRequest("Alice"));
        Long id = white.game().id();
        var start = new CyclicBarrier(2);
        try (var pool = Executors.newFixedThreadPool(2)) {
            var bob = pool.submit(() -> claim(id, "Bob", start));
            var carol = pool.submit(() -> claim(id, "Carol", start));
            var first = bob.get(20, TimeUnit.SECONDS);
            var second = carol.get(20, TimeUnit.SECONDS);
            assertNotEquals(first == null, second == null, "Exactly one join must succeed");
            var winner = first != null ? first : second;
            var saved = service.getGameById(id).orElseThrow();
            assertEquals("ACTIVE", saved.status());
            assertEquals(first != null ? "Bob" : "Carol", saved.blackPlayerName());
            assertEquals(winner.game().blackPlayerName(), saved.blackPlayerName());
            service.makeMove(id, "Bearer " + white.token(), "e2e4", 0);
            service.makeMove(id, "Bearer " + winner.token(), "e7e5", 1);
        }
    }
}
