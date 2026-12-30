
package com.chess3d.backend.controller;

import com.chess3d.backend.dto.ChessMoveResponse;
import com.chess3d.backend.dto.CreateGameRequest;
import com.chess3d.backend.dto.GameResponse;
import com.chess3d.backend.dto.GameSync;
import com.chess3d.backend.dto.JoinGameRequest;
import com.chess3d.backend.dto.SubmitMoveRequest;
import com.chess3d.backend.dto.PlayerSession;
import com.chess3d.backend.dto.UndoMoveRequest;
import com.chess3d.backend.service.GameService;
import jakarta.validation.Valid;

import java.util.List;
import java.util.Optional;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/games")
public class GameController {

    private final GameService gameService;

    public GameController(GameService gameService) {
        this.gameService = gameService;
    }

    @PostMapping
    public ResponseEntity<PlayerSession> createGame(
            @Valid @RequestBody CreateGameRequest request) {

        PlayerSession response = gameService.createGame(request);
        return ResponseEntity
                .status(HttpStatus.CREATED)
                .header("Cache-Control", "no-store")
                .body(response);
    }

    // Serialize pairing through transaction commit, including an initially empty queue.
    @PostMapping("/match")
    public synchronized ResponseEntity<PlayerSession> match(
            @Valid @RequestBody CreateGameRequest request,
            @RequestHeader("X-Match-Key") String key) {
        return ResponseEntity.ok().header("Cache-Control", "no-store").body(gameService.match(request, key));
    }

    @GetMapping
    public ResponseEntity<java.util.List<GameResponse>> getAllGames() {

        java.util.List<GameResponse> games = gameService.getAllGames();
        return ResponseEntity.ok(games);
    }

    @GetMapping("/{id}")
    public ResponseEntity<GameResponse> getGameById(@PathVariable Long id,
            @RequestHeader(value = "Authorization", required = false) String auth) {
        gameService.requireReadable(id, auth);

        Optional<GameResponse> game = gameService.getGameById(id);
        if (game.isPresent()) {
            return ResponseEntity.ok(game.get());
        }
        return ResponseEntity.notFound().build();
    }

    @PostMapping("/{id}/join")
    public ResponseEntity<PlayerSession> joinGame(
            @PathVariable Long id,
            @Valid @RequestBody JoinGameRequest request) {

        PlayerSession response = gameService.joinGame(
                id,
                request.blackPlayerName(), request.inviteCode());

        return ResponseEntity.ok().header("Cache-Control", "no-store").body(response);
    }

    @PostMapping("/{id}/moves")
    public ResponseEntity<ChessMoveResponse> makeMove(
            @PathVariable Long id,
            @RequestHeader(value = "Authorization", required = false) String authorization,
            @Valid @RequestBody SubmitMoveRequest request) {

        ChessMoveResponse response = gameService.makeMove(
                id,
                authorization,
                request.uciMove(), request.expectedRevision());

        return ResponseEntity.ok(response);
    }

    @GetMapping("/{id}/sync")
    public GameSync syncGame(@PathVariable Long id, @RequestParam(required = false) Long afterId,
            @RequestHeader(value = "Authorization", required = false) String auth) {
        gameService.requireReadable(id, auth);
        return gameService.syncGame(id, afterId);
    }

    @GetMapping("/{id}/moves")
    public ResponseEntity<List<ChessMoveResponse>> getMoveHistory(
            @PathVariable Long id,
            @RequestHeader(value = "Authorization", required = false) String auth) {
        gameService.requireReadable(id, auth);

        List<ChessMoveResponse> moves = gameService.getMoveHistory(id);

        return ResponseEntity.ok(moves);
    }

    @PostMapping("/{id}/offer")
    public GameResponse offer(@PathVariable Long id,
            @RequestHeader(value = "Authorization", required = false) String authorization,
            @RequestParam GameService.OfferAction action, @RequestParam long revision) {
        return gameService.offer(id, authorization, action, revision);
    }

    @PostMapping("/{id}/cancel")
    public GameResponse cancelInvite(@PathVariable Long id,
            @RequestHeader(value = "Authorization", required = false) String authorization) {
        return gameService.finishGame(id, authorization, true);
    }

    @PostMapping("/{id}/resign")
    public GameResponse resign(@PathVariable Long id,
            @RequestHeader(value = "Authorization", required = false) String authorization) {
        return gameService.finishGame(id, authorization, false);
    }

    @PostMapping("/{id}/undo")
    public ResponseEntity<GameResponse> undoLastMove(
            @PathVariable Long id,
            @RequestHeader(value = "Authorization", required = false) String authorization,
            @Valid @RequestBody UndoMoveRequest request) {

        GameResponse response = gameService.undoLastMove(id, authorization, request);

        return ResponseEntity.ok(response);
    }

}
