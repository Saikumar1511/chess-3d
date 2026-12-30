package com.chess3d.backend.service;

import com.chess3d.backend.entity.Game;
import com.chess3d.backend.repository.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class Results {
    private final PlayerRepository players;
    private final GameRepository games;
    public Results(PlayerRepository players, GameRepository games) {
        this.players = players;
        this.games = games;
    }

    @Transactional
    public void expire(Long id) {
        Game game = games.findByIdForUpdate(id).orElseThrow();
        long now = System.currentTimeMillis();
        if (!game.flagged(now)) return;
        game.settleClock(now);
        game.setStatus("COMPLETED");
        game.setGameResult(game.getCurrentTurn() + "_TIMEOUT");
        game.offer(null, null);
        game.clearUndo();
        record(game);
    }

    // The caller holds the game row lock. Lock accounts in a stable order as well.
    public void record(Game game) {
        String w = game.getWhiteAccount(), b = game.getBlackAccount();
        if (w == null || b == null || game.getRatingChange() != null || !"COMPLETED".equals(game.getStatus())) return;
        double score = switch (game.getGameResult()) {
            case "WHITE_WINS", "BLACK_TIMEOUT", "BLACK_RESIGNED" -> 1;
            case "BLACK_WINS", "WHITE_TIMEOUT", "WHITE_RESIGNED" -> 0;
            case "DRAW", "AGREED_DRAW" -> .5;
            default -> throw new IllegalStateException("Unexpected rated result");
        };
        boolean first = w.compareTo(b) < 0;
        var a = players.lock(first ? w : b);
        var z = players.lock(first ? b : w);
        var white = first ? a : z;
        var black = first ? z : a;
        double expected = 1 / (1 + Math.pow(10, (black.rating() - white.rating()) / 400.0));
        int delta = (int) Math.round(32 * (score - expected));
        white.record(score, delta);
        black.record(1 - score, -delta);
        game.setRatingChange(delta);
    }
}
