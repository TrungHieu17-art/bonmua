package com.tthu3d.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.tthu3d.dto.CompanionOptions;
import com.tthu3d.dto.CompanionReply;
import com.tthu3d.exception.ApiException;
import com.tthu3d.model.Letter;
import com.tthu3d.model.LetterPurpose;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;

@ExtendWith(MockitoExtension.class)
class CompanionServiceTest {

    @Mock
    CompanionAi ai;
    @Mock
    LetterService letterService;
    @InjectMocks
    CompanionService service;

    private Letter letter(LetterPurpose purpose) {
        Letter l = new Letter();
        l.setAuthorId("someone");
        l.setContent("lời nhắn " + purpose);
        l.setPurpose(purpose);
        return l;
    }

    // ── options: "model" lựa chọn của AI ─────────────────────────────────
    @Test
    void options_firstMenuItemIsReadingLetters_andMoodsMirrorEveryPurpose() {
        CompanionOptions o = service.options();

        assertEquals("read_letters", o.menu().get(0).id());
        assertEquals("Hôm nay bạn thế nào?", o.moodQuestion());
        assertEquals("Bạn muốn thư gửi cho người cần nó để làm gì?", o.composerQuestion());
        assertEquals(LetterPurpose.values().length, o.moods().size());
        assertEquals(LetterPurpose.values().length, o.purposes().size());
        assertTrue(o.purposes().stream().anyMatch(p -> p.key().equals("COMFORT") && p.label().equals("An ủi")));
    }

    // ── chọn nút tâm trạng ──────────────────────────────────────────────
    @Test
    void chosenMood_withAiDisabled_usesFallbackIntro_andLettersOfThatPurpose() {
        when(ai.isEnabled()).thenReturn(false);
        when(letterService.sky("u1", LetterPurpose.COMFORT, 3)).thenReturn(List.of(letter(LetterPurpose.COMFORT)));

        CompanionReply reply = service.readLetters("u1", LetterPurpose.COMFORT, null);

        assertEquals(LetterPurpose.COMFORT, reply.purpose());
        assertEquals(LetterPurpose.COMFORT.getFallbackIntro(), reply.intro());
        assertTrue(reply.matched());
        assertEquals(1, reply.letters().size());
        verify(ai, never()).advise(anyString(), any());
    }

    @Test
    void chosenMood_withAiEnabled_usesAiIntro_butKeepsThePlayersChoice() {
        when(ai.isEnabled()).thenReturn(true);
        when(ai.advise(LetterPurpose.COMFORT.getMoodLabel(), LetterPurpose.COMFORT))
                .thenReturn(Optional.of(new CompanionAi.Advice(LetterPurpose.COMFORT, "Mình ở đây với bạn.")));
        when(letterService.sky(any(), eq(LetterPurpose.COMFORT), eq(3))).thenReturn(List.of(letter(LetterPurpose.COMFORT)));

        CompanionReply reply = service.readLetters(null, LetterPurpose.COMFORT, "");

        assertEquals("Mình ở đây với bạn.", reply.intro());
        assertEquals(LetterPurpose.COMFORT, reply.purpose());
    }

    // ── tự kể bằng lời ───────────────────────────────────────────────────
    @Test
    void freeText_withAiEnabled_usesAiPurposeAndIntro() {
        when(ai.isEnabled()).thenReturn(true);
        when(ai.advise("hôm nay thi trượt", null))
                .thenReturn(Optional.of(new CompanionAi.Advice(LetterPurpose.ENCOURAGE, "Một lần vấp chưa là hết đâu.")));
        when(letterService.sky(any(), eq(LetterPurpose.ENCOURAGE), eq(3))).thenReturn(List.of(letter(LetterPurpose.ENCOURAGE)));

        CompanionReply reply = service.readLetters(null, null, "hôm nay thi trượt");

        assertEquals(LetterPurpose.ENCOURAGE, reply.purpose());
        assertEquals("Một lần vấp chưa là hết đâu.", reply.intro());
    }

    @Test
    void freeText_whenAiFails_fallsBackToKeywordClassification() {
        when(ai.isEnabled()).thenReturn(true);
        when(ai.advise(anyString(), isNull())).thenReturn(Optional.empty());
        when(letterService.sky(any(), eq(LetterPurpose.COMFORT), eq(3))).thenReturn(List.of(letter(LetterPurpose.COMFORT)));

        CompanionReply reply = service.readLetters(null, null, "Hôm nay mình buồn lắm");

        assertEquals(LetterPurpose.COMFORT, reply.purpose());
        assertEquals(LetterPurpose.COMFORT.getFallbackIntro(), reply.intro());
    }

    @Test
    void freeText_whenAiThrows_conversationStillWorks() {
        when(ai.isEnabled()).thenReturn(true);
        when(ai.advise(anyString(), any())).thenThrow(new IllegalStateException("boom"));
        when(letterService.sky(any(), eq(LetterPurpose.CELEBRATE), eq(3))).thenReturn(List.of(letter(LetterPurpose.CELEBRATE)));

        CompanionReply reply = service.readLetters(null, null, "vui quá hôm nay");

        assertEquals(LetterPurpose.CELEBRATE, reply.purpose());
    }

    @Test
    void freeText_withNoRecognisableMood_defaultsToCompany() {
        when(ai.isEnabled()).thenReturn(false);
        when(letterService.sky(any(), eq(LetterPurpose.COMPANY), eq(3))).thenReturn(List.of(letter(LetterPurpose.COMPANY)));

        assertEquals(LetterPurpose.COMPANY, service.readLetters(null, null, "hôm nay trời mưa").purpose());
    }

    // ── không có thư đúng mục đích ───────────────────────────────────────
    @Test
    void whenNoLetterMatchesThePurpose_readsOtherLetters_andSaysMatchedFalse() {
        when(ai.isEnabled()).thenReturn(false);
        when(letterService.sky("u1", LetterPurpose.GRATITUDE, 3)).thenReturn(List.of());
        when(letterService.sky("u1", null, 3)).thenReturn(List.of(letter(LetterPurpose.COMFORT)));

        CompanionReply reply = service.readLetters("u1", LetterPurpose.GRATITUDE, null);

        assertFalse(reply.matched());
        assertEquals(1, reply.letters().size());
    }

    @Test
    void whenSkyIsCompletelyEmpty_returnsEmptyListNotAnError() {
        when(ai.isEnabled()).thenReturn(false);
        when(letterService.sky(any(), any(), eq(3))).thenReturn(List.of());

        CompanionReply reply = service.readLetters(null, LetterPurpose.COMFORT, null);

        assertTrue(reply.letters().isEmpty());
        assertFalse(reply.matched());
    }

    // ── an toàn & kiểm tra đầu vào ───────────────────────────────────────
    @Test
    void crisisPhrase_getsFixedSupportMessage_andNeverReachesTheAi() {
        when(letterService.sky(any(), eq(LetterPurpose.COMFORT), eq(3))).thenReturn(List.of(letter(LetterPurpose.COMFORT)));

        CompanionReply reply = service.readLetters(null, null, "mình muốn tự tử");

        assertEquals(RuleBasedMood.CRISIS_INTRO, reply.intro());
        assertEquals(LetterPurpose.COMFORT, reply.purpose());
        verify(ai, never()).advise(anyString(), any());
    }

    @Test
    void noMoodAtAll_isBadRequest() {
        ApiException ex = assertThrows(ApiException.class, () -> service.readLetters(null, null, "   "));
        assertEquals(HttpStatus.BAD_REQUEST, ex.getStatus());
        ApiException ex2 = assertThrows(ApiException.class, () -> service.readLetters(null, null, null));
        assertEquals(HttpStatus.BAD_REQUEST, ex2.getStatus());
    }

    @Test
    void veryLongMood_isTruncatedBeforeReachingTheAi() {
        when(ai.isEnabled()).thenReturn(true);
        when(ai.advise(anyString(), any())).thenReturn(Optional.empty());
        when(letterService.sky(any(), any(), eq(3))).thenReturn(List.of());

        service.readLetters(null, null, "buồn ".repeat(500));

        org.mockito.ArgumentCaptor<String> sent = org.mockito.ArgumentCaptor.forClass(String.class);
        verify(ai).advise(sent.capture(), any());
        assertTrue(sent.getValue().length() <= CompanionService.MAX_MOOD_LENGTH);
    }
}
