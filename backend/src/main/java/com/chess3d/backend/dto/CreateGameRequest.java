
package com.chess3d.backend.dto;

import jakarta.validation.constraints.NotBlank;

public record CreateGameRequest(

        @NotBlank(message = "White player name is required")
        String whitePlayerName,
        @jakarta.validation.constraints.Min(0) @jakarta.validation.constraints.Max(60) int minutes,
        Boolean privateGame

) {
    public CreateGameRequest { privateGame = Boolean.TRUE.equals(privateGame); }
    public CreateGameRequest(String name, int minutes) { this(name, minutes, false); }
    public CreateGameRequest(String name) { this(name, 0, false); }
}
