package com.tthu3d.dto;

import java.util.List;

/**
 * "Model" lựa chọn của AI: frontend dựng hộp thoại và ô chọn mục đích khi viết thư từ đây,
 * nên muốn thêm/sửa lựa chọn chỉ cần sửa ở backend (LetterPurpose + CompanionService.options()).
 */
public record CompanionOptions(
        String name,
        String greeting,
        List<MenuItem> menu,
        String moodQuestion,
        List<MoodOption> moods,
        String composerQuestion,
        List<PurposeOption> purposes) {

    /** Mục trong menu của AI. Mục đầu tiên là "đọc vài bức thư". */
    public record MenuItem(String id, String label) {
    }

    /** Một tâm trạng bấm được; {@code purpose} là khoá gửi lại ở /companion/read-letters. */
    public record MoodOption(String purpose, String label) {
    }

    /** Một mục đích khi viết thư (ô chọn ở màn soạn thư). */
    public record PurposeOption(String key, String label, String hint) {
    }
}
