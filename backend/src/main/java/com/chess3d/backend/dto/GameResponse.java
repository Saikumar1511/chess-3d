
package com.chess3d.backend.dto;

import java.time.LocalDateTime;

public record GameResponse(
                Long id,
                String whitePlayerName,
                String blackPlayerName,
                String status,
                String currentTurn,
                LocalDateTime createdAt,
                String gameResult,
                String currentFen,
                String undoRequestedBy,
                String undoRequestId,
                long boardRevision,
                int minutes,
                long whiteMs,
                long blackMs,
                String offeredBy,
                String offerType,
                Long rematchId,
                boolean swapped,
                boolean privateGame,
                boolean matchmaking,
                String accountSeat, boolean rated, Integer ratingChange) {
}
