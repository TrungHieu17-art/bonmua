package com.tthu3d.repository;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.tthu3d.model.Letter;
import com.tthu3d.model.LetterPurpose;
import com.tthu3d.model.LetterStatus;
import java.time.LocalDateTime;
import java.util.EnumSet;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

/** Truy vấn JPA/JPQL chạy thật trên H2 (profile test). @Transactional: mỗi test tự rollback. */
@SpringBootTest
@ActiveProfiles("test")
@Transactional
class LetterRepositoryTest {

    @Autowired
    LetterRepository repo;

    @BeforeEach
    void clean() {
        repo.deleteAll();
    }

    private Letter save(String author, LetterStatus status, LocalDateTime createdAt) {
        Letter l = new Letter();
        l.setAuthorId(author);
        l.setContent("thư của " + author);
        l.setStatus(status);
        l.setCreatedAt(createdAt);
        return repo.saveAndFlush(l);
    }

    @Test
    void findByAuthorId_returnsOnlyThatAuthor_newestFirst() {
        LocalDateTime now = LocalDateTime.now();
        Letter older = save("a", LetterStatus.DRAFT, now.minusHours(2));
        Letter newer = save("a", LetterStatus.SENT, now.minusHours(1));
        save("b", LetterStatus.SENT, now);

        List<Letter> result = repo.findByAuthorIdOrderByCreatedAtDesc("a");

        assertEquals(List.of(newer.getId(), older.getId()), result.stream().map(Letter::getId).toList());
    }

    private Letter savePurpose(String author, LetterStatus status, LetterPurpose purpose) {
        Letter l = new Letter();
        l.setAuthorId(author);
        l.setContent("thư");
        l.setStatus(status);
        l.setPurpose(purpose);
        return repo.saveAndFlush(l);
    }

    @Test
    void findSkyIds_onlyReturnsSentLetters() {
        Letter sent = savePurpose("a", LetterStatus.SENT, LetterPurpose.COMFORT);
        savePurpose("a", LetterStatus.DRAFT, LetterPurpose.COMFORT);
        savePurpose("a", LetterStatus.HIDDEN, LetterPurpose.COMFORT);

        assertEquals(List.of(sent.getId()), repo.findSkyIds(LetterStatus.SENT, EnumSet.allOf(LetterPurpose.class), ""));
    }

    @Test
    void findSkyIds_filtersByPurpose() {
        Letter comfort = savePurpose("a", LetterStatus.SENT, LetterPurpose.COMFORT);
        savePurpose("a", LetterStatus.SENT, LetterPurpose.CELEBRATE);

        assertEquals(List.of(comfort.getId()), repo.findSkyIds(LetterStatus.SENT, EnumSet.of(LetterPurpose.COMFORT), ""));
        assertEquals(2, repo.findSkyIds(LetterStatus.SENT, EnumSet.allOf(LetterPurpose.class), "").size());
    }

    @Test
    void findSkyIds_skipsTheViewersOwnLetters() {
        savePurpose("a", LetterStatus.SENT, LetterPurpose.COMFORT);
        Letter fromB = savePurpose("b", LetterStatus.SENT, LetterPurpose.COMFORT);

        assertEquals(List.of(fromB.getId()), repo.findSkyIds(LetterStatus.SENT, EnumSet.allOf(LetterPurpose.class), "a"));
        assertTrue(repo.findSkyIds(LetterStatus.SENT, EnumSet.allOf(LetterPurpose.class), "b").stream().noneMatch(id -> id.equals(fromB.getId())));
    }

    @Test
    void purpose_isPersistedAndReadBack() {
        Letter l = savePurpose("a", LetterStatus.DRAFT, LetterPurpose.GRATITUDE);
        assertEquals(LetterPurpose.GRATITUDE, repo.findById(l.getId()).orElseThrow().getPurpose());
    }

    @Test
    void findByStatusIn_returnsRequestedStatusesNewestFirst() {
        LocalDateTime now = LocalDateTime.now();
        Letter sent = save("a", LetterStatus.SENT, now.minusMinutes(5));
        Letter hidden = save("a", LetterStatus.HIDDEN, now);
        save("a", LetterStatus.DRAFT, now);

        List<Letter> result = repo.findByStatusInOrderByCreatedAtDesc(List.of(LetterStatus.SENT, LetterStatus.HIDDEN));

        assertEquals(List.of(hidden.getId(), sent.getId()), result.stream().map(Letter::getId).toList());
    }

    @Test
    void updatedAt_isRefreshedOnUpdate() throws InterruptedException {
        Letter l = save("a", LetterStatus.DRAFT, LocalDateTime.now());
        LocalDateTime before = l.getUpdatedAt();
        Thread.sleep(5);
        l.setContent("đã sửa");
        repo.saveAndFlush(l);
        assertTrue(l.getUpdatedAt().isAfter(before));
    }

    @Test
    void contentUpTo500Chars_isPersisted_withVietnameseDiacritics() {
        Letter l = new Letter();
        l.setAuthorId("a");
        l.setContent(("ắằẳẵặ ".repeat(100)).substring(0, 500)); // 600 ký tự mẫu, cắt đúng 500
        repo.saveAndFlush(l);
        repo.flush();
        assertEquals(500, repo.findById(l.getId()).orElseThrow().getContent().length());
    }
}
