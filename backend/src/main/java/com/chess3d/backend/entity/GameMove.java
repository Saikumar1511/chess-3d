
package com.chess3d.backend.entity;

import jakarta.persistence.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "game_moves", uniqueConstraints = {
        @UniqueConstraint(name = "uk_game_ply", columnNames = { "game_id", "ply_number" })
})
public class GameMove {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "game_id", nullable = false)
    private Game game;

    @Column(name = "ply_number", nullable = false)
    private Integer plyNumber;

    @Column(name = "player_color", nullable = false)
    private String playerColor;

    @Column(name = "uci_move", nullable = false, length = 5)
    private String uciMove;

    @Column(name = "fen_after", nullable = false, length = 100)
    private String fenAfter;

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt;

    public GameMove() {
    }

    @PrePersist
    protected void onCreate() {
        createdAt = LocalDateTime.now();
    }

    public Long getId() {
        return id;
    }

    public Game getGame() {
        return game;
    }

    public void setGame(Game game) {
        this.game = game;
    }

    public Integer getPlyNumber() {
        return plyNumber;
    }

    public void setPlyNumber(Integer plyNumber) {
        this.plyNumber = plyNumber;
    }

    public String getPlayerColor() {
        return playerColor;
    }

    public void setPlayerColor(String playerColor) {
        this.playerColor = playerColor;
    }

    public String getUciMove() {
        return uciMove;
    }

    public void setUciMove(String uciMove) {
        this.uciMove = uciMove;
    }

    public String getFenAfter() {
        return fenAfter;
    }

    public void setFenAfter(String fenAfter) {
        this.fenAfter = fenAfter;
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }
}
