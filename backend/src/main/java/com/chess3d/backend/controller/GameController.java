
package com.chess3d.backend.controller;

import com.chess3d.backend.dto.ChessMoveResponse;
import com.chess3d.backend.dto.CreateGameRequest;
import com.chess3d.backend.dto.GameResponse;
import com.chess3d.backend.dto.JoinGameRequest;
import com.chess3d.backend.dto.SubmitMoveRequest;
import com.chess3d.backend.dto.UndoMoveRequest;
import com.chess3d.backend.service.GameService;
import jakarta.validation.Valid;

import java.util.List;
import java.util.Optional;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@CrossOrigin(origins = "http://localhost:5173")
@RestController
@RequestMapping("/api/games")
public class GameController {

    private final GameService gameService;

    public GameController(GameService gameService) {
        this.gameService = gameService;
    }

    @PostMapping
    public ResponseEntity<GameResponse> createGame(
            @Valid @RequestBody CreateGameRequest request) {

        GameResponse response = gameService.createGame(request);
        return ResponseEntity
                .status(HttpStatus.CREATED)
                .body(response);
    }

    @GetMapping
    public ResponseEntity<java.util.List<GameResponse>> getAllGames() {

        java.util.List<GameResponse> games = gameService.getAllGames();
        return ResponseEntity.ok(games);
    }

    @GetMapping("/{id}")
    public ResponseEntity<GameResponse> getGameById(@PathVariable Long id) {

        Optional<GameResponse> game = gameService.getGameById(id);
        if (game.isPresent()) {
            return ResponseEntity.ok(game.get());
        }
        return ResponseEntity.notFound().build();
    }

    @PostMapping("/{id}/join")
    public ResponseEntity<GameResponse> joinGame(
            @PathVariable Long id,
            @Valid @RequestBody JoinGameRequest request) {

        GameResponse response = gameService.joinGame(
                id,
                request.blackPlayerName());

        return ResponseEntity.ok(response);
    }

    @PostMapping("/{id}/moves")
    public ResponseEntity<ChessMoveResponse> makeMove(
            @PathVariable Long id,
            @Valid @RequestBody SubmitMoveRequest request) {

        ChessMoveResponse response = gameService.makeMove(
                id,
                request.playerName(),
                request.uciMove());

        return ResponseEntity.ok(response);
    }

    @GetMapping("/{id}/moves")
    public ResponseEntity<List<ChessMoveResponse>> getMoveHistory(
            @PathVariable Long id) {

        List<ChessMoveResponse> moves = gameService.getMoveHistory(id);

        return ResponseEntity.ok(moves);
    }

    @PostMapping("/{id}/undo")
    public ResponseEntity<GameResponse> undoLastMove(
            @PathVariable Long id,
            @Valid @RequestBody UndoMoveRequest request) {

        GameResponse response = gameService.undoLastMove(id, request.playerName());

        return ResponseEntity.ok(response);
    }

}
