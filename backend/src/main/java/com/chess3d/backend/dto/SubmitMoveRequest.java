package com.chess3d.backend.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;

public record SubmitMoveRequest(

        @NotBlank(message = "Player name is required") String playerName,

        @NotBlank(message = "Move is required") @Pattern(regexp = "^[a-hA-H][1-8][a-hA-H][1-8][qQrRbBnN]?$", message = "Invalid UCI move format. Example: e2e4") String uciMove

) {
}