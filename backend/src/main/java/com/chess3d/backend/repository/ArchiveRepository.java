package com.chess3d.backend.repository;

import com.chess3d.backend.entity.Archive;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface ArchiveRepository extends JpaRepository<Archive,Long> {
    List<Archive> findByOwnerOrderById(String owner);
    boolean existsByOwnerAndGameKey(String owner, String gameKey);
}
