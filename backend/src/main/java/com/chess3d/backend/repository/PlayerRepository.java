package com.chess3d.backend.repository;

import com.chess3d.backend.entity.Player;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.*;

public interface PlayerRepository extends JpaRepository<Player, String> {
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select p from Player p where p.username = ?1")
    Player lock(String name);
}
