package com.chess3d.backend.dto;

import java.util.List;

public record GameSync(GameResponse game, boolean reset, List<ChessMoveResponse> moves) {}
