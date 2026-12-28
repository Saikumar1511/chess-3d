package com.chess3d.backend.repository;

import com.chess3d.backend.entity.GameMove;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;

public interface GameMoveRepository extends JpaRepository<GameMove, Long> {

    List<GameMove> findByGameIdOrderByPlyNumberAsc(Long gameId);

    Optional<GameMove> findByGameIdAndId(Long gameId, Long id);

    Optional<GameMove> findFirstByGameIdOrderByPlyNumberDesc(Long gameId);

    List<GameMove> findByGameIdAndPlyNumberGreaterThanOrderByPlyNumberAsc(Long gameId, int ply);
}