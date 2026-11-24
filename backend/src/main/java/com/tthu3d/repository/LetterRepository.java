package com.tthu3d.repository;

import com.tthu3d.model.Letter;
import com.tthu3d.model.LetterPurpose;
import com.tthu3d.model.LetterStatus;
import java.util.Collection;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface LetterRepository extends JpaRepository<Letter, String> {

    List<Letter> findByAuthorIdOrderByCreatedAtDesc(String authorId);

    List<Letter> findByStatusInOrderByCreatedAtDesc(Collection<LetterStatus> statuses);

    List<Letter> findAllByOrderByCreatedAtDesc();

    /**
     * Id các thư có thể rút ra từ "không trung": đúng trạng thái, thuộc một trong các mục đích, và KHÔNG của {@code authorId}.
     * Người xem chưa đăng nhập truyền authorId = "" (không thư nào có tác giả rỗng nên không loại thư nào).
     */
    @Query("select l.id from Letter l where l.status = :status and l.purpose in :purposes and l.authorId <> :authorId")
    List<String> findSkyIds(@Param("status") LetterStatus status,
                            @Param("purposes") Collection<LetterPurpose> purposes,
                            @Param("authorId") String authorId);
}
