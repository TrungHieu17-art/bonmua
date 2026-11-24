package com.tthu3d.dto;

import com.tthu3d.model.Letter;
import com.tthu3d.model.LetterPurpose;
import com.tthu3d.model.LetterStatus;
import java.time.LocalDateTime;

/** Thư nhìn từ phía chủ thư (hòm thư của tôi). */
public record LetterResponse(String id, String content, LetterPurpose purpose, LetterStatus status,
                             LocalDateTime createdAt, LocalDateTime updatedAt,
                             LocalDateTime sentAt, String moderationNote) {

    public static LetterResponse from(Letter l) {
        return new LetterResponse(l.getId(), l.getContent(), l.getPurpose(), l.getStatus(),
                l.getCreatedAt(), l.getUpdatedAt(), l.getSentAt(), l.getModerationNote());
    }
}
