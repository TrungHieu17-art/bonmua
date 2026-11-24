package com.tthu3d.service;

import com.tthu3d.dto.CompanionOptions;
import com.tthu3d.dto.CompanionReply;
import com.tthu3d.dto.SkyLetterResponse;
import com.tthu3d.exception.ApiException;
import com.tthu3d.model.Letter;
import com.tthu3d.model.LetterPurpose;
import java.util.Arrays;
import java.util.List;
import java.util.Optional;
import org.springframework.stereotype.Service;

/**
 * Chú Cuội: hiểu tâm trạng → chọn mục đích → rút vài thư ẩn danh hợp tâm trạng để đọc.
 * Luồng hội thoại (hỏi gì, nút nào) do frontend dựng từ {@link #options()}.
 */
@Service
public class CompanionService {

    static final int LETTERS_PER_READ = 3;
    static final int MAX_MOOD_LENGTH = 200;

    private final CompanionAi ai;
    private final LetterService letterService;

    public CompanionService(CompanionAi ai, LetterService letterService) {
        this.ai = ai;
        this.letterService = letterService;
    }

    /** Các lựa chọn của AI — menu đầu tiên luôn là "đọc vài bức thư". Cũng là danh sách mục đích cho màn soạn thư. */
    public CompanionOptions options() {
        return new CompanionOptions(
                "Chú Cuội",
                "Chào bạn, mình là Chú Cuội. Đêm nay trăng sáng quá, mình ngồi đây đọc thư của mọi người. Bạn cần mình giúp gì không?",
                List.of(new CompanionOptions.MenuItem("read_letters", "Đọc vài bức thư dành cho mình")),
                "Hôm nay bạn thế nào?",
                Arrays.stream(LetterPurpose.values())
                        .map(p -> new CompanionOptions.MoodOption(p.name(), p.getMoodLabel())).toList(),
                "Bạn muốn thư gửi cho người cần nó để làm gì?",
                Arrays.stream(LetterPurpose.values())
                        .map(p -> new CompanionOptions.PurposeOption(p.name(), p.getLabel(), p.getHint())).toList());
    }

    /**
     * @param viewerId id người đang xem (null nếu chưa đăng nhập) — để không đọc lại thư do chính họ viết
     * @param chosen   tâm trạng đã bấm (có thể null)
     * @param mood     tâm trạng tự kể (có thể null/rỗng)
     */
    public CompanionReply readLetters(String viewerId, LetterPurpose chosen, String mood) {
        String trimmed = mood == null ? "" : mood.trim();
        final String text = trimmed.length() > MAX_MOOD_LENGTH ? trimmed.substring(0, MAX_MOOD_LENGTH) : trimmed;
        if (chosen == null && text.isEmpty()) {
            throw ApiException.badRequest("Hãy chọn một tâm trạng hoặc kể cho mình nghe nhé.");
        }

        LetterPurpose purpose;
        String intro;
        if (RuleBasedMood.isCrisis(text)) {
            // An toàn trước hết: câu nói nguy cấp luôn nhận lời hỗ trợ cố định, không phụ thuộc AI
            purpose = LetterPurpose.COMFORT;
            intro = RuleBasedMood.CRISIS_INTRO;
        } else {
            Optional<CompanionAi.Advice> advice = askAi(text.isEmpty() ? chosen.getMoodLabel() : text, chosen);
            purpose = chosen != null ? chosen
                    : advice.map(CompanionAi.Advice::purpose)
                            .or(() -> RuleBasedMood.classify(text))
                            .orElse(LetterPurpose.COMPANY);
            intro = advice.map(CompanionAi.Advice::intro).orElse(purpose.getFallbackIntro());
        }

        List<Letter> picked = letterService.sky(viewerId, purpose, LETTERS_PER_READ);
        boolean matched = !picked.isEmpty();
        if (!matched) {
            picked = letterService.sky(viewerId, null, LETTERS_PER_READ); // chưa có thư hợp → đọc thư khác thay vì để trống
        }
        return new CompanionReply(purpose, intro, matched, picked.stream().map(SkyLetterResponse::from).toList());
    }

    private Optional<CompanionAi.Advice> askAi(String moodText, LetterPurpose chosen) {
        if (!ai.isEnabled()) {
            return Optional.empty();
        }
        try {
            return ai.advise(moodText, chosen);
        } catch (RuntimeException ex) {
            return Optional.empty(); // AI hỏng không được làm hỏng cả cuộc trò chuyện
        }
    }
}
