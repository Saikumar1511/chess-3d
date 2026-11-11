
package com.chess3d.backend.dto;

import jakarta.validation.constraints.NotBlank;

public record CreateGameRequest(

        @NotBlank(message = "White player name is required")
        String whitePlayerName

) {
}
