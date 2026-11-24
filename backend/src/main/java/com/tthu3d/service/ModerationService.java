package com.tthu3d.service;

import com.tthu3d.exception.ApiException;
import com.tthu3d.model.Letter;
import com.tthu3d.model.LetterStatus;
import com.tthu3d.repository.LetterRepository;
import java.util.List;
import org.springframework.stereotype.Service;

/** Kiểm duyệt: ẩn thư SENT vi phạm (bắt buộc có lý do) và khôi phục thư HIDDEN. Người kiểm duyệt không thấy người gửi. */
@Service
public class ModerationService {

    private final LetterRepository letters;

    public ModerationService(LetterRepository letters) {
        this.letters = letters;
    }

    public List<Letter> listSentAndHidden() {
        return letters.findByStatusInOrderByCreatedAtDesc(List.of(LetterStatus.SENT, LetterStatus.HIDDEN));
    }

    public Letter hide(String letterId, String reason) {
        Letter letter = require(letterId);
        if (letter.getStatus() != LetterStatus.SENT) {
            throw ApiException.badRequest("Chỉ thư đã gửi mới ẩn được.");
        }
        letter.setStatus(LetterStatus.HIDDEN);
        letter.setModerationNote(reason.trim());
        return letters.save(letter);
    }

    public Letter restore(String letterId) {
        Letter letter = require(letterId);
        if (letter.getStatus() != LetterStatus.HIDDEN) {
            throw ApiException.badRequest("Chỉ thư đang bị ẩn mới khôi phục được.");
        }
        letter.setStatus(LetterStatus.SENT);
        letter.setModerationNote(null);
        return letters.save(letter);
    }

    private Letter require(String letterId) {
        return letters.findById(letterId).orElseThrow(() -> ApiException.notFound("Không tìm thấy thư."));
    }
}
