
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

    @Column(length = 32)
    private byte[] inviteHash;
    private String queueKey;

    public byte[] getInviteHash() { return inviteHash; }
    public void setInviteHash(byte[] value) { inviteHash = value; }
    public String getQueueKey() { return queueKey; }
    public void setQueueKey(String value) { queueKey = value; }

    private String whiteAccount;
    private String blackAccount;
    private Integer ratingChange;
    public String getWhiteAccount() { return whiteAccount; }
    public String getBlackAccount() { return blackAccount; }
    public void setWhiteAccount(String name) { whiteAccount = name; }
    public void setBlackAccount(String name) { blackAccount = name; }
    public Integer getRatingChange() { return ratingChange; }
    public void setRatingChange(int value) { ratingChange = value; }
    public String seatOf(String name) {
        if (name == null) return null;
        if (name.equals(whiteAccount)) return "WHITE";
        if (name.equals(blackAccount)) return "BLACK";
        return null;
    }

    private Integer minutes;
    private Long whiteMs;
    private Long blackMs;
    private Long turnStarted;
    private String offeredBy;
    private String offerType;
    private Long rematchId;
    private Boolean swapped;

    public void configureClock(int minutes) {
        this.minutes = minutes;
        whiteMs = blackMs = minutes * 60000L;
    }

    public int getMinutes() { return minutes == null ? 0 : minutes; }

    public void startClock(long now) {
        if (getMinutes() > 0) turnStarted = now;
    }

    public long remaining(String color, long now) {
        if (getMinutes() == 0) return 0;
        long balance = "WHITE".equals(color) ? whiteMs : blackMs;
        if (turnStarted != null && color.equals(currentTurn) && "ACTIVE".equals(status)) {
            balance -= Math.max(0, now - turnStarted);
        }
        return Math.max(0, balance);
    }

    public boolean flagged(long now) {
        return getMinutes() > 0 && "ACTIVE".equals(status) && remaining(currentTurn, now) == 0;
    }

    public void settleClock(long now) {
        if (getMinutes() == 0) return;
        whiteMs = remaining("WHITE", now);
        blackMs = remaining("BLACK", now);
        turnStarted = now;
    }

    public String getOfferedBy() { return offeredBy; }
    public String getOfferType() { return offerType; }
    public Long getRematchId() { return rematchId; }
    public boolean isSwapped() { return Boolean.TRUE.equals(swapped); }
    public void offer(String by, String type) { offeredBy = by; offerType = type; }
    public void linkRematch(Long id, boolean swap) { rematchId = id; swapped = swap; }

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
