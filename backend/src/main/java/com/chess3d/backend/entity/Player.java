package com.chess3d.backend.entity;

import jakarta.persistence.*;
import java.security.*;
import javax.crypto.SecretKeyFactory;
import javax.crypto.spec.PBEKeySpec;

@Entity
@Table(name = "players")
public class Player {
    @Id @Column(length = 24)
    private String username;
    @Column(nullable = false, length = 16)
    private byte[] salt;
    @Column(nullable = false, length = 32)
    private byte[] passwordHash;
    private int iterations;
    private String bio = "";
    private int rating = 1200;
    private int wins, losses, draws;

    protected Player() {}

    public Player(String name, String password) {
        username = name;
        salt = new byte[16];
        new SecureRandom().nextBytes(salt);
        iterations = 600000;
        passwordHash = derive(password);
    }

    private byte[] derive(String password) {
        var spec = new PBEKeySpec(password.toCharArray(), salt, iterations, 256);
        try {
            return SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(spec).getEncoded();
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException(e);
        } finally {
            spec.clearPassword();
        }
    }

    public boolean matches(String password) { return MessageDigest.isEqual(passwordHash, derive(password)); }
    public void setBio(String value) { bio = value; }
    public int rating() { return rating; }
    public void record(double score, int delta) {
        rating += delta;
        if (score == 1) wins++;
        else if (score == 0) losses++;
        else draws++;
    }
    public record Profile(String username, String bio, int rating, int wins, int losses, int draws) {}
    public Profile profile() { return new Profile(username, bio, rating, wins, losses, draws); }
}
