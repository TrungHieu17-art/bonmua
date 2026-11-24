package com.tthu3d.dto;

import com.tthu3d.model.Letter;
import com.tthu3d.model.LetterPurpose;
import java.time.LocalDateTime;

/** Thư ở "không trung": CỐ Ý không có bất kỳ thông tin người gửi nào. */
public record SkyLetterResponse(String id, String content, LetterPurpose purpose, LocalDateTime sentAt) {

    public static SkyLetterResponse from(Letter l) {
        return new SkyLetterResponse(l.getId(), l.getContent(), l.getPurpose(), l.getSentAt());
    }
}
