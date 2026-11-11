package com.chess3d.backend.dto;

import java.time.LocalDateTime;

public record ChessMoveResponse(
        Long id,
        Integer plyNumber,
        String playerColor,
        String uciMove,
        String fenAfter,
        LocalDateTime createdAt) {
}