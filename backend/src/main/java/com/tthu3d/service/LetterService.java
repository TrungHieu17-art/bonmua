package com.tthu3d.service;

import com.tthu3d.exception.ApiException;
import com.tthu3d.model.Letter;
import com.tthu3d.model.LetterPurpose;
import com.tthu3d.model.LetterStatus;
import com.tthu3d.repository.LetterRepository;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Collections;
import java.util.EnumSet;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Nghiệp vụ thư của người dùng.
 * Vòng đời: DRAFT --send--> SENT --(kiểm duyệt ẩn)--> HIDDEN. Chủ thư sửa/xóa được ở mọi trạng thái
 * (riêng thư HIDDEN chỉ xóa được, không sửa), nên người gửi không thể "vượt mặt" kiểm duyệt bằng cách sửa lại.
 */
@Service
public class LetterService {

    static final int DEFAULT_SKY_SIZE = 6;
    static final int MAX_SKY_SIZE = 20;

    private final LetterRepository letters;

    public LetterService(LetterRepository letters) {
        this.letters = letters;
    }

    public Letter createDraft(String userId, String content, LetterPurpose purpose) {
        Letter letter = new Letter();
        letter.setAuthorId(userId);
        letter.setContent(content.trim());
        letter.setPurpose(purpose);
        return letters.save(letter);
    }

    public List<Letter> listMine(String userId) {
        return letters.findByAuthorIdOrderByCreatedAtDesc(userId);
    }

    public Letter update(String userId, String letterId, String content, LetterPurpose purpose) {
        Letter letter = requireOwned(userId, letterId);
        if (letter.getStatus() == LetterStatus.HIDDEN) {
            throw ApiException.badRequest("Thư đã bị ẩn bởi kiểm duyệt nên không thể sửa.");
        }
        letter.setContent(content.trim());
        letter.setPurpose(purpose);
        return letters.save(letter);
    }

    public void delete(String userId, String letterId) {
        letters.delete(requireOwned(userId, letterId));
    }

    /** Xác nhận gửi: đưa thư nháp lên "không trung". */
    @Transactional
    public Letter send(String userId, String letterId) {
        Letter letter = requireOwned(userId, letterId);
        if (letter.getStatus() != LetterStatus.DRAFT) {
            throw ApiException.badRequest("Chỉ thư nháp mới gửi được.");
        }
        letter.setStatus(LetterStatus.SENT);
        letter.setSentAt(LocalDateTime.now());
        return letters.save(letter);
    }

    /**
     * Lấy ngẫu nhiên tối đa {@code size} thư đã gửi (lọc theo {@code purpose} nếu khác null).
     * Nếu biết người mở ({@code viewerId != null}) thì loại thư của chính họ.
     * Cách làm: lấy danh sách id, xáo trộn, cắt N phần tử đầu, rồi mới nạp nội dung — độc lập với loại CSDL
     * (không dùng ORDER BY RANDOM() vì mỗi CSDL một cú pháp). Đủ nhanh cho quy mô đồ án.
     */
    public List<Letter> sky(String viewerId, LetterPurpose purpose, Integer size) {
        int limit = size == null ? DEFAULT_SKY_SIZE : Math.max(1, Math.min(size, MAX_SKY_SIZE));
        Collection<LetterPurpose> purposes = purpose == null ? EnumSet.allOf(LetterPurpose.class) : EnumSet.of(purpose);
        List<String> ids = new ArrayList<>(letters.findSkyIds(LetterStatus.SENT, purposes, viewerId == null ? "" : viewerId));
        Collections.shuffle(ids);
        List<String> picked = ids.subList(0, Math.min(limit, ids.size()));

        Map<String, Letter> byId = letters.findAllById(picked).stream()
                .collect(Collectors.toMap(Letter::getId, Function.identity()));
        return picked.stream().map(byId::get).filter(l -> l != null).toList(); // giữ thứ tự đã xáo
    }

    private Letter requireOwned(String userId, String letterId) {
        Letter letter = letters.findById(letterId)
                .orElseThrow(() -> ApiException.notFound("Không tìm thấy thư."));
        if (!letter.getAuthorId().equals(userId)) {
            throw ApiException.forbidden("Đây không phải thư của bạn.");
        }
        return letter;
    }
}
