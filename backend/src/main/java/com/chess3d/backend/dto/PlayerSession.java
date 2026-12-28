package com.chess3d.backend.dto;

// Returned only to the player who claimed this seat.
public record PlayerSession(GameResponse game, String token) {
    @Override
    public String toString() {
        return "PlayerSession[game=" + game + ", token=REDACTED]";
    }
}
