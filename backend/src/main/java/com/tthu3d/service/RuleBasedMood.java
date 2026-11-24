package com.tthu3d.service;

import com.tthu3d.model.LetterPurpose;
import java.text.Normalizer;
import java.util.Optional;

/**
 * Hiểu tâm trạng bằng từ khoá — chạy không cần mạng/API key. Dùng khi chưa cấu hình Claude hoặc khi gọi Claude lỗi,
 * và LUÔN dùng để phát hiện câu nói nguy cấp (an toàn không được phụ thuộc vào AI).
 */
public final class RuleBasedMood {

    static final String CRISIS_INTRO = "Mình rất tiếc khi nghe điều đó. Bạn không phải một mình đâu — hãy nói chuyện với "
            + "người thân, bạn bè tin cậy hoặc một đường dây hỗ trợ tâm lý ở nơi bạn sống nhé. Mình ở đây cùng bạn.";

    private static final String[] CRISIS_KEYWORDS = {
            "tu tu", "tu sat", "khong muon song", "muon chet", "ket thuc cuoc song", "chet di cho xong", "lam hai ban than"};

    private RuleBasedMood() {
    }

    /** Bỏ dấu tiếng Việt (kể cả đ), hạ chữ thường, gộp khoảng trắng — để "Buồn quá" khớp "buon". */
    public static String normalize(String text) {
        if (text == null) {
            return "";
        }
        String noAccent = Normalizer.normalize(text, Normalizer.Form.NFD)
                .replaceAll("\\p{M}", "")
                .replace('đ', 'd').replace('Đ', 'D');
        return noAccent.toLowerCase().replaceAll("[^a-z0-9\\s]", " ").replaceAll("\\s+", " ").trim();
    }

    public static boolean isCrisis(String text) {
        String normalized = normalize(text);
        for (String keyword : CRISIS_KEYWORDS) {
            if (normalized.contains(keyword)) {
                return true;
            }
        }
        return false;
    }

    /** Mục đích có nhiều từ khoá khớp nhất; hoà hoặc không khớp gì thì rỗng. */
    public static Optional<LetterPurpose> classify(String text) {
        String normalized = " " + normalize(text) + " ";
        LetterPurpose best = null;
        int bestScore = 0;
        boolean tie = false;
        for (LetterPurpose purpose : LetterPurpose.values()) {
            int score = 0;
            for (String keyword : purpose.getKeywords()) {
                if (normalized.contains(" " + keyword + " ") || normalized.contains(" " + keyword)) {
                    score++;
                }
            }
            if (score > bestScore) {
                best = purpose;
                bestScore = score;
                tie = false;
            } else if (score == bestScore && score > 0) {
                tie = true;
            }
        }
        return tie || best == null ? Optional.empty() : Optional.of(best);
    }
}
