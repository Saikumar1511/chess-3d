
package com.chess3d.backend.dto;

import jakarta.validation.constraints.NotBlank;

public record CreateGameRequest(

        @NotBlank(message = "White player name is required")
        String whitePlayerName,
        @jakarta.validation.constraints.Min(0) @jakarta.validation.constraints.Max(60) int minutes

) {
    public CreateGameRequest(String name) { this(name, 0); }
}
