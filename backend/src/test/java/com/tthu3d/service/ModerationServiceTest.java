package com.tthu3d.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.when;

import com.tthu3d.exception.ApiException;
import com.tthu3d.model.Letter;
import com.tthu3d.model.LetterStatus;
import com.tthu3d.repository.LetterRepository;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class ModerationServiceTest {

    @Mock
    LetterRepository letters;
    @InjectMocks
    ModerationService service;

    private Letter letter(LetterStatus status) {
        Letter l = new Letter();
        l.setAuthorId("u1");
        l.setContent("nội dung");
        l.setStatus(status);
        return l;
    }

    @Test
    void hide_sentLetter_setsHiddenWithReason() {
        Letter l = letter(LetterStatus.SENT);
        when(letters.findById(l.getId())).thenReturn(Optional.of(l));
        when(letters.save(l)).thenReturn(l);
        Letter result = service.hide(l.getId(), "  spam  ");
        assertEquals(LetterStatus.HIDDEN, result.getStatus());
        assertEquals("spam", result.getModerationNote());
    }

    @Test
    void hide_draftLetter_isRejected() {
        Letter l = letter(LetterStatus.DRAFT);
        when(letters.findById(l.getId())).thenReturn(Optional.of(l));
        assertThrows(ApiException.class, () -> service.hide(l.getId(), "spam"));
    }

    @Test
    void restore_hiddenLetter_backToSentAndClearsNote() {
        Letter l = letter(LetterStatus.HIDDEN);
        l.setModerationNote("spam");
        when(letters.findById(l.getId())).thenReturn(Optional.of(l));
        when(letters.save(l)).thenReturn(l);
        Letter result = service.restore(l.getId());
        assertEquals(LetterStatus.SENT, result.getStatus());
        assertNull(result.getModerationNote());
    }

    @Test
    void restore_sentLetter_isRejected() {
        Letter l = letter(LetterStatus.SENT);
        when(letters.findById(l.getId())).thenReturn(Optional.of(l));
        assertThrows(ApiException.class, () -> service.restore(l.getId()));
    }
}
