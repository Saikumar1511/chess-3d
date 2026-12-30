
package com.chess3d.backend.entity;

import jakarta.persistence.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "games")
public class Game {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "white_player_name", nullable = false)
    private String whitePlayerName;

    @Column(name = "black_player_name")
    private String blackPlayerName;

    @Column(nullable = false)
    private String status;

    @Column(name = "current_turn", nullable = false)
    private String currentTurn;

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt;

    // Older games start at revision zero when the column is added.
    @Column(name = "board_revision")
    private Long boardRevision;

    public long getBoardRevision() { return boardRevision == null ? 0 : boardRevision; }
    public void advanceRevision() { boardRevision = getBoardRevision() + 1; }

    @Column(name = "current_fen", length = 100)
    private String currentFen;

    @Column(name = "game_result", length = 20)
    private String gameResult;

    @Column(name = "white_token_hash", length = 32)
    private byte[] whiteTokenHash;

    @Column(name = "black_token_hash", length = 32)
    private byte[] blackTokenHash;

    public void setWhiteTokenHash(byte[] hash) { whiteTokenHash = hash; }
    public void setBlackTokenHash(byte[] hash) { blackTokenHash = hash; }
    public byte[] getWhiteTokenHash() { return whiteTokenHash; }
    public byte[] getBlackTokenHash() { return blackTokenHash; }

    @Column(name = "undo_requested_by", length = 5)
    private String undoRequestedBy;

    @Column(name = "undo_request_id", length = 36)
    private String undoRequestId;

    public String getUndoRequestedBy() { return undoRequestedBy; }
    public String getUndoRequestId() { return undoRequestId; }

    public void requestUndo(String color) {
        undoRequestedBy = color;
        undoRequestId = java.util.UUID.randomUUID().toString();
    }

    public void clearUndo() {
        undoRequestedBy = null;
        undoRequestId = null;
    }

    // Required by JPA
    public Game() {
    }

    @PrePersist
    protected void onCreate() {
        createdAt = LocalDateTime.now();
    }

    public Long getId() {
        return id;
    }

    public String getWhitePlayerName() {
        return whitePlayerName;
    }

    public void setWhitePlayerName(String whitePlayerName) {
        this.whitePlayerName = whitePlayerName;
    }

    public String getBlackPlayerName() {
        return blackPlayerName;
    }

    public void setBlackPlayerName(String blackPlayerName) {
        this.blackPlayerName = blackPlayerName;
    }

    public String getStatus() {
        return status;
    }

    public void setStatus(String status) {
        this.status = status;
    }

    public String getCurrentTurn() {
        return currentTurn;
    }

    public void setCurrentTurn(String currentTurn) {
        this.currentTurn = currentTurn;
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }

    public String getCurrentFen() {
        return currentFen;
    }

    public void setCurrentFen(String currentFen) {
        this.currentFen = currentFen;
    }

    public String getGameResult() {
        return gameResult;
    }

    public void setGameResult(String gameResult) {
        this.gameResult = gameResult;
    }
}
