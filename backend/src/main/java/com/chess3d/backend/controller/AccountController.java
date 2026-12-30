package com.chess3d.backend.controller;

import com.chess3d.backend.entity.Player;
import com.chess3d.backend.repository.PlayerRepository;
import com.chess3d.backend.service.AccountSession;
import jakarta.persistence.EntityManager;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import java.util.*;

@RestController
@RequestMapping("/api/account")
public class AccountController {
    private final com.chess3d.backend.repository.ArchiveRepository archives;
    private final PlayerRepository players;
    private final EntityManager entities;
    private final Map<String, Attempts> attempts = new HashMap<>();
    private record Attempts(long expires, int count) {}
    public record Credentials(@NotNull @Pattern(regexp="[a-zA-Z0-9_]{3,24}") String username,
                              @NotBlank @Size(min=12,max=128) String password) {
        @Override public String toString() { return "Credentials[redacted]"; }
    }
    public record Edit(@NotNull @Size(max=160) String bio) {}

    public AccountController(PlayerRepository players, EntityManager entities, com.chess3d.backend.repository.ArchiveRepository archives) {
        this.archives = archives;
        this.players = players;
        this.entities = entities;
    }

    private synchronized void limit(String address) {
        long now = System.currentTimeMillis();
        attempts.values().removeIf(a -> a.expires <= now);
        var old = attempts.getOrDefault(address, new Attempts(now + 60000, 0));
        if (old.count >= 15) throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS);
        attempts.put(address, new Attempts(old.expires, old.count + 1));
    }

    @GetMapping
    public Map<String, Object> current() {
        String name = AccountSession.current();
        if (name == null) return Map.of();
        return Map.of("profile", players.findById(name).orElseThrow().profile());
    }

    @PostMapping("/register")
    @Transactional
    public Player.Profile register(@Valid @RequestBody Credentials input, HttpServletRequest request) {
        limit(request.getRemoteAddr());
        String name = input.username().toLowerCase(Locale.ROOT);
        if (players.existsById(name)) throw new ResponseStatusException(HttpStatus.CONFLICT);
        Player player = new Player(name, input.password());
        // Persist only. A concurrent registration must never merge over an existing account.
        entities.persist(player);
        entities.flush();
        AccountSession.signIn(request, name);
        return player.profile();
    }

    @PostMapping("/login")
    public Player.Profile login(@Valid @RequestBody Credentials input, HttpServletRequest request) {
        limit(request.getRemoteAddr());
        String name = input.username().toLowerCase(Locale.ROOT);
        Player player = players.findById(name).orElse(null);
        if (player == null || !player.matches(input.password())) throw new ResponseStatusException(HttpStatus.UNAUTHORIZED);
        AccountSession.signIn(request, name);
        return player.profile();
    }

    @PostMapping("/profile")
    @Transactional
    public Player.Profile edit(@Valid @RequestBody Edit input) {
        String name = AccountSession.current();
        if (name == null) throw new ResponseStatusException(HttpStatus.UNAUTHORIZED);
        Player player = players.lock(name);
        player.setBio(input.bio().trim());
        return player.profile();
    }

    public record SavedGame(@NotNull @Pattern(regexp="[a-f0-9]{32}") String id,
                            @NotBlank @Size(max=50000) String content) {}

    private String owner() {
        String name = AccountSession.current();
        if (name == null) throw new ResponseStatusException(HttpStatus.UNAUTHORIZED);
        return name;
    }

    @GetMapping("/history")
    public List<String> history() {
        return archives.findByOwnerOrderById(owner()).stream()
                .map(com.chess3d.backend.entity.Archive::getContent).toList();
    }

    @PostMapping("/history")
    @Transactional
    public Map<String, Object> save(@Valid @RequestBody SavedGame game) {
        String name = owner();
        players.lock(name);
        if (!archives.existsByOwnerAndGameKey(name, game.id())) {
            archives.save(new com.chess3d.backend.entity.Archive(name, game.id(), game.content()));
        }
        return Map.of();
    }

    @PostMapping("/logout")
    public Map<String, Object> logout(HttpServletRequest request) {
        var session = request.getSession(false);
        if (session != null) session.invalidate();
        return Map.of();
    }
}
