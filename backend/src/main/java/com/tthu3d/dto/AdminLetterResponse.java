package com.tthu3d.dto;

import com.tthu3d.model.Letter;
import com.tthu3d.model.LetterPurpose;
import com.tthu3d.model.LetterStatus;
import java.time.LocalDateTime;

/** Chỉ ADMIN được thấy: đầy đủ mọi trạng thái và tên người gửi. */
public record AdminLetterResponse(String id, String content, LetterPurpose purpose, LetterStatus status,
                                  String authorUsername, LocalDateTime createdAt, LocalDateTime sentAt,
                                  String moderationNote) {

    public static AdminLetterResponse from(Letter l, String authorUsername) {
        return new AdminLetterResponse(l.getId(), l.getContent(), l.getPurpose(), l.getStatus(), authorUsername,
                l.getCreatedAt(), l.getSentAt(), l.getModerationNote());
    }
}
