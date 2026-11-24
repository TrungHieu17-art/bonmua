package com.tthu3d.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.tthu3d.model.LetterPurpose;
import java.util.Optional;
import org.junit.jupiter.api.Test;

/** Không gọi Claude thật: chỉ kiểm tra việc bật/tắt theo API key và cách đọc + kiểm tra câu trả lời của model. */
class CompanionAiTest {

    @Test
    void withoutApiKey_isDisabled_andAdvisesNothing() {
        CompanionAi ai = new CompanionAi("", "claude-opus-5", 8);
        assertFalse(ai.isEnabled());
        assertTrue(ai.advise("mình buồn", null).isEmpty());
        assertFalse(new CompanionAi("   ", "claude-opus-5", 8).isEnabled());
    }

    @Test
    void withApiKey_isEnabled() {
        assertTrue(new CompanionAi("sk-ant-test-khong-goi-that", "claude-opus-5", 8).isEnabled());
    }

    @Test
    void parse_readsPurposeAndIntro() {
        Optional<CompanionAi.Advice> advice =
                CompanionAi.parse("PURPOSE: COMFORT\nINTRO: Mình ở đây với bạn nhé.", null);
        assertEquals(LetterPurpose.COMFORT, advice.orElseThrow().purpose());
        assertEquals("Mình ở đây với bạn nhé.", advice.orElseThrow().intro());
    }

    @Test
    void parse_isCaseAndWhitespaceTolerant_andIgnoresExtraLines() {
        Optional<CompanionAi.Advice> advice = CompanionAi.parse(
                "Đây là kết quả:\n  purpose:  encourage \n  Intro:   Cố lên bạn nhé  \nCảm ơn!", null);
        assertEquals(LetterPurpose.ENCOURAGE, advice.orElseThrow().purpose());
        assertEquals("Cố lên bạn nhé", advice.orElseThrow().intro());
    }

    @Test
    void parse_whenPlayerAlreadyChosen_keepsTheirChoiceEvenIfModelDisagrees() {
        Optional<CompanionAi.Advice> advice =
                CompanionAi.parse("PURPOSE: CELEBRATE\nINTRO: Chúc mừng bạn!", LetterPurpose.COMFORT);
        assertEquals(LetterPurpose.COMFORT, advice.orElseThrow().purpose());
    }

    @Test
    void parse_whenPlayerAlreadyChosen_doesNotNeedAPurposeLine() {
        Optional<CompanionAi.Advice> advice = CompanionAi.parse("INTRO: Mình nghe đây.", LetterPurpose.COMPANY);
        assertEquals(LetterPurpose.COMPANY, advice.orElseThrow().purpose());
    }

    @Test
    void parse_rejectsUnknownPurposeAndMissingPieces() {
        assertTrue(CompanionAi.parse("PURPOSE: HACK_THE_PLANET\nINTRO: xin chào", null).isEmpty());
        assertTrue(CompanionAi.parse("PURPOSE: COMFORT", null).isEmpty()); // thiếu INTRO
        assertTrue(CompanionAi.parse("INTRO: không có mục đích", null).isEmpty());
        assertTrue(CompanionAi.parse("INTRO:    ", LetterPurpose.COMFORT).isEmpty());
        assertTrue(CompanionAi.parse("hoàn toàn lạc đề", null).isEmpty());
        assertTrue(CompanionAi.parse("", null).isEmpty());
        assertTrue(CompanionAi.parse(null, null).isEmpty());
    }

    @Test
    void parse_capsIntroLength_andStripsControlCharacters() {
        String longIntro = "a".repeat(500);
        CompanionAi.Advice advice = CompanionAi.parse("PURPOSE: COMFORT\nINTRO: " + longIntro, null).orElseThrow();
        assertTrue(advice.intro().length() <= CompanionAi.MAX_INTRO_LENGTH);
        assertTrue(advice.intro().endsWith("…"));

        CompanionAi.Advice cleaned = CompanionAi.parse("PURPOSE: COMFORT\nINTRO: xin\tchào\u0007 bạn", null).orElseThrow();
        assertEquals("xin chào bạn", cleaned.intro().replace("  ", " "));
    }
}
