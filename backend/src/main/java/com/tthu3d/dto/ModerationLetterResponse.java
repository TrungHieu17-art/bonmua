package com.tthu3d.dto;

import com.tthu3d.model.Letter;
import com.tthu3d.model.LetterPurpose;
import com.tthu3d.model.LetterStatus;
import java.time.LocalDateTime;

/** Thư nhìn từ phía kiểm duyệt: có trạng thái và lý do ẩn, nhưng không lộ người gửi. */
public record ModerationLetterResponse(String id, String content, LetterPurpose purpose, LetterStatus status,
                                       LocalDateTime sentAt, String moderationNote) {

    public static ModerationLetterResponse from(Letter l) {
        return new ModerationLetterResponse(l.getId(), l.getContent(), l.getPurpose(), l.getStatus(),
                l.getSentAt(), l.getModerationNote());
    }
}
