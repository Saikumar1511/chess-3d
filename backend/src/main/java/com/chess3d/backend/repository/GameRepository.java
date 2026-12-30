
package com.chess3d.backend.repository;

import com.chess3d.backend.entity.Game;

import jakarta.persistence.LockModeType;

import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface GameRepository extends JpaRepository<Game, Long> {
    @Query("SELECT g.id FROM Game g WHERE g.status='ACTIVE' AND g.minutes > 0 AND " +
           "g.turnStarted + (CASE WHEN g.currentTurn='WHITE' THEN g.whiteMs ELSE g.blackMs END) <= ?1")
    java.util.List<Long> overdue(long now);

    @org.springframework.data.jpa.repository.Modifying
    @Query("UPDATE Game g SET g.status = 'COMPLETED', g.gameResult = 'EXPIRED' " +
            "WHERE g.status = 'WAITING' AND g.createdAt <= :cutoff")
    int expireInvitations(@Param("cutoff") java.time.LocalDateTime cutoff);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT g FROM Game g WHERE g.status='WAITING' AND g.queueKey IS NOT NULL " +
           "AND g.createdAt > :cutoff ORDER BY g.id")
    java.util.List<Game> lockQueue(@Param("cutoff") java.time.LocalDateTime cutoff);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT g FROM Game g WHERE g.id = :id")
    Optional<Game> findByIdForUpdate(@Param("id") Long id);

}
