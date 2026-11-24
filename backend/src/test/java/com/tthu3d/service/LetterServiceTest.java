package com.tthu3d.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.tthu3d.exception.ApiException;
import com.tthu3d.model.Letter;
import com.tthu3d.model.LetterPurpose;
import com.tthu3d.model.LetterStatus;
import com.tthu3d.repository.LetterRepository;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;

@ExtendWith(MockitoExtension.class)
class LetterServiceTest {

    @Mock
    LetterRepository letters;
    @InjectMocks
    LetterService service;

    private Letter letterOf(String author, LetterStatus status) {
        Letter l = new Letter();
        l.setAuthorId(author);
        l.setContent("xin chào");
        l.setStatus(status);
        return l;
    }

    @Test
    void createDraft_startsAsDraftOwnedByUser() {
        when(letters.save(any(Letter.class))).thenAnswer(inv -> inv.getArgument(0));
        Letter l = service.createDraft("u1", "  chào trăng  ", LetterPurpose.COMFORT);
        assertEquals(LetterStatus.DRAFT, l.getStatus());
        assertEquals("u1", l.getAuthorId());
        assertEquals("chào trăng", l.getContent());
    }

    @Test
    void send_movesDraftToSentAndStampsTime() {
        Letter l = letterOf("u1", LetterStatus.DRAFT);
        when(letters.findById(l.getId())).thenReturn(Optional.of(l));
        when(letters.save(l)).thenReturn(l);
        Letter sent = service.send("u1", l.getId());
        assertEquals(LetterStatus.SENT, sent.getStatus());
        assertNotNull(sent.getSentAt());
    }

    @Test
    void send_rejectsLetterThatIsNotDraft() {
        Letter l = letterOf("u1", LetterStatus.SENT);
        when(letters.findById(l.getId())).thenReturn(Optional.of(l));
        ApiException ex = assertThrows(ApiException.class, () -> service.send("u1", l.getId()));
        assertEquals(HttpStatus.BAD_REQUEST, ex.getStatus());
    }

    @Test
    void update_byAnotherUser_isForbidden() {
        Letter l = letterOf("u1", LetterStatus.DRAFT);
        when(letters.findById(l.getId())).thenReturn(Optional.of(l));
        ApiException ex = assertThrows(ApiException.class, () -> service.update("u2", l.getId(), "hack", LetterPurpose.COMFORT));
        assertEquals(HttpStatus.FORBIDDEN, ex.getStatus());
        verify(letters, never()).save(any());
    }

    @Test
    void update_hiddenLetter_isRejected() {
        Letter l = letterOf("u1", LetterStatus.HIDDEN);
        when(letters.findById(l.getId())).thenReturn(Optional.of(l));
        ApiException ex = assertThrows(ApiException.class, () -> service.update("u1", l.getId(), "sửa lại", LetterPurpose.COMFORT));
        assertEquals(HttpStatus.BAD_REQUEST, ex.getStatus());
    }

    @Test
    void update_byOwnerOnSentLetter_isAllowed() {
        Letter l = letterOf("u1", LetterStatus.SENT);
        when(letters.findById(l.getId())).thenReturn(Optional.of(l));
        when(letters.save(l)).thenReturn(l);
        Letter updated = service.update("u1", l.getId(), "  nội dung mới ", LetterPurpose.CELEBRATE);
        assertEquals("nội dung mới", updated.getContent());
        assertEquals(LetterStatus.SENT, updated.getStatus()); // sửa không làm đổi trạng thái
        assertEquals(LetterPurpose.CELEBRATE, updated.getPurpose());
    }

    @Test
    void delete_byAnotherUser_isForbidden() {
        Letter l = letterOf("u1", LetterStatus.SENT);
        when(letters.findById(l.getId())).thenReturn(Optional.of(l));
        ApiException ex = assertThrows(ApiException.class, () -> service.delete("u2", l.getId()));
        assertEquals(HttpStatus.FORBIDDEN, ex.getStatus());
        verify(letters, never()).delete(any());
    }

    @Test
    void send_byAnotherUser_isForbidden() {
        Letter l = letterOf("u1", LetterStatus.DRAFT);
        when(letters.findById(l.getId())).thenReturn(Optional.of(l));
        ApiException ex = assertThrows(ApiException.class, () -> service.send("u2", l.getId()));
        assertEquals(HttpStatus.FORBIDDEN, ex.getStatus());
    }

    @Test
    void listMine_delegatesToRepositoryByAuthor() {
        Letter l = letterOf("u1", LetterStatus.DRAFT);
        when(letters.findByAuthorIdOrderByCreatedAtDesc("u1")).thenReturn(List.of(l));
        assertEquals(List.of(l), service.listMine("u1"));
    }

    @Test
    void delete_unknownLetter_isNotFound() {
        when(letters.findById("x")).thenReturn(Optional.empty());
        ApiException ex = assertThrows(ApiException.class, () -> service.delete("u1", "x"));
        assertEquals(HttpStatus.NOT_FOUND, ex.getStatus());
    }

    private void stubLoad(Letter... all) {
        when(letters.findAllById(any())).thenAnswer(inv -> {
            Iterable<String> ids = inv.getArgument(0);
            java.util.Set<String> wanted = new java.util.HashSet<>();
            ids.forEach(wanted::add);
            return List.of(all).stream().filter(l -> wanted.contains(l.getId())).toList();
        });
    }

    @Test
    void sky_forLoggedInViewer_passesViewerIdToExcludeOwnLetters_andHonoursSize() {
        Letter a = letterOf("u2", LetterStatus.SENT);
        Letter b = letterOf("u3", LetterStatus.SENT);
        Letter c = letterOf("u4", LetterStatus.SENT);
        when(letters.findSkyIds(eq(LetterStatus.SENT), any(), eq("u1"))).thenReturn(List.of(a.getId(), b.getId(), c.getId()));
        stubLoad(a, b, c);

        List<Letter> result = service.sky("u1", null, 2);

        assertEquals(2, result.size());
        assertTrue(result.stream().noneMatch(l -> l.getAuthorId().equals("u1")));
    }

    @Test
    void sky_forAnonymousViewer_usesEmptyAuthorIdSoNothingIsExcluded() {
        when(letters.findSkyIds(eq(LetterStatus.SENT), any(), eq(""))).thenReturn(List.of());
        assertTrue(service.sky(null, null, 9999).isEmpty());
        verify(letters).findSkyIds(eq(LetterStatus.SENT), any(), eq(""));
    }

    @Test
    void sky_withoutPurpose_searchesEveryPurpose() {
        when(letters.findSkyIds(any(), any(), any())).thenReturn(List.of());
        service.sky("u1", null, 6);
        ArgumentCaptor<Collection<LetterPurpose>> captor = ArgumentCaptor.forClass(Collection.class);
        verify(letters).findSkyIds(eq(LetterStatus.SENT), captor.capture(), eq("u1"));
        assertEquals(java.util.EnumSet.allOf(LetterPurpose.class), java.util.EnumSet.copyOf(captor.getValue()));
    }

    @Test
    void sky_withPurpose_searchesOnlyThatPurpose() {
        when(letters.findSkyIds(any(), any(), any())).thenReturn(List.of());
        service.sky("u1", LetterPurpose.COMFORT, 6);
        ArgumentCaptor<Collection<LetterPurpose>> captor = ArgumentCaptor.forClass(Collection.class);
        verify(letters).findSkyIds(eq(LetterStatus.SENT), captor.capture(), eq("u1"));
        assertEquals(List.of(LetterPurpose.COMFORT), List.copyOf(captor.getValue()));
    }

    @Test
    void sky_neverReturnsMoreThanTheCap() {
        List<Letter> many = new java.util.ArrayList<>();
        for (int i = 0; i < 30; i++) {
            many.add(letterOf("u2", LetterStatus.SENT));
        }
        when(letters.findSkyIds(any(), any(), any())).thenReturn(many.stream().map(Letter::getId).toList());
        stubLoad(many.toArray(new Letter[0]));
        assertEquals(LetterService.MAX_SKY_SIZE, service.sky(null, null, 9999).size());
        assertEquals(1, service.sky(null, null, 0).size());
    }
}
