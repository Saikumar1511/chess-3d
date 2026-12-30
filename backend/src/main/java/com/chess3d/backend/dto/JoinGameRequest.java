package com.chess3d.backend.dto;

import jakarta.validation.constraints.NotBlank;

public record JoinGameRequest(

        @NotBlank(message = "Black player name is required") String blackPlayerName, String inviteCode

) {
}