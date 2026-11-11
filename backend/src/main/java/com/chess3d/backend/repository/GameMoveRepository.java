package com.chess3d.backend.repository;

import com.chess3d.backend.entity.GameMove;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface GameMoveRepository extends JpaRepository<GameMove, Long> {

    List<GameMove> findByGameIdOrderByPlyNumberAsc(Long gameId);

    long countByGameId(Long gameId);
}