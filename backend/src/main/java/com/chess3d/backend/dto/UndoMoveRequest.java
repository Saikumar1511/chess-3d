package com.chess3d.backend.dto;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;

public record UndoMoveRequest(@NotNull Action action, @NotNull @Positive Long moveId, String requestId) {
    public enum Action { REQUEST, ACCEPT, DECLINE, CANCEL }
}
