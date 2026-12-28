package com.chess3d.backend.dto;

import jakarta.validation.constraints.NotBlank;

public record UndoMoveRequest(
        @NotBlank String playerName) {
}