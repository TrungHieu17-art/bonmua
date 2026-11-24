package com.tthu3d.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.tthu3d.model.LetterPurpose;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;

class RuleBasedMoodTest {

    @Test
    void normalize_removesVietnameseAccentsIncludingD() {
        assertEquals("dang buon qua", RuleBasedMood.normalize("Đang BUỒN quá!!"));
        assertEquals("", RuleBasedMood.normalize(null));
        assertEquals("a b", RuleBasedMood.normalize("  a   ,  b "));
    }

    @ParameterizedTest
    @CsvSource(delimiter = '|', value = {
            "Hôm nay mình buồn lắm|COMFORT",
            "Áp lực deadline quá, mệt mỏi rồi|ENCOURAGE",
            "Mình thấy cô đơn, một mình giữa đêm|COMPANY",
            "Vui quá, được điểm cao!|CELEBRATE",
            "Bình yên và biết ơn mọi người|GRATITUDE",
            "BUỒN|COMFORT"})
    void classify_picksThePurposeWithMostKeywordHits(String text, LetterPurpose expected) {
        assertEquals(Optional.of(expected), RuleBasedMood.classify(text));
    }

    @ParameterizedTest
    @ValueSource(strings = {"", "   ", "asdf qwer", "hôm nay trời mưa"})
    void classify_returnsEmptyWhenNothingMatches(String text) {
        assertTrue(RuleBasedMood.classify(text).isEmpty());
    }

    @Test
    void classify_returnsEmptyOnATie() {
        // "buồn" (COMFORT) và "vui" (CELEBRATE) mỗi bên 1 từ khoá → không đoán bừa
        assertTrue(RuleBasedMood.classify("vừa buồn vừa vui").isEmpty());
    }

    @ParameterizedTest
    @ValueSource(strings = {"Mình muốn tự tử", "không muốn sống nữa", "Muốn CHẾT đi cho xong", "tự sát"})
    void isCrisis_detectsDistressPhrases(String text) {
        assertTrue(RuleBasedMood.isCrisis(text));
    }

    @ParameterizedTest
    @ValueSource(strings = {"mình buồn", "tự tin hơn", "cô đơn quá", ""})
    void isCrisis_doesNotFlagOrdinarySadness(String text) {
        assertFalse(RuleBasedMood.isCrisis(text));
    }

    @Test
    void everyPurposeHasKeywordsAndFallbackIntro() {
        for (LetterPurpose p : LetterPurpose.values()) {
            assertTrue(p.getKeywords().length > 0, p + " thiếu từ khoá");
            assertFalse(p.getFallbackIntro().isBlank(), p + " thiếu lời dẫn dự phòng");
            assertFalse(p.getLabel().isBlank());
            assertFalse(p.getMoodLabel().isBlank());
        }
    }
}
