package com.chess3d.backend.entity;

import jakarta.persistence.*;

@Entity
@Table(name="local_history",uniqueConstraints=@UniqueConstraint(columnNames={"owner_name","game_key"}))
public class Archive {
    @Id @GeneratedValue(strategy=GenerationType.IDENTITY)
    private Long id;
    @Column(name="owner_name",nullable=false,length=24)
    private String owner;
    @Column(name="game_key",nullable=false,length=36)
    private String gameKey;
    @Column(nullable=false, columnDefinition="TEXT")
    private String content;

    protected Archive() {}
    public Archive(String owner, String gameKey, String content) {
        this.owner = owner;
        this.gameKey = gameKey;
        this.content = content;
    }
    public String getContent() { return content; }
}
