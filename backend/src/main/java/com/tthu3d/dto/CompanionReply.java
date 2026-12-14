package com.tthu3d.dto;

import com.tthu3d.model.LetterPurpose;
import java.util.List;

/**
 * Câu trả lời của AI Ông già Noel.
 *
 * @param purpose tâm trạng/mục đích AI hiểu được
 * @param intro   lời dẫn ấm áp (do Claude viết, hoặc câu có sẵn khi chưa có API key)
 * @param matched true nếu các thư đúng mục đích; false nếu chưa có thư hợp nên AI đọc thư khác
 * @param letters vài bức thư ẩn danh để đọc (có thể rỗng nếu "không trung" còn trống)
 */
public record CompanionReply(LetterPurpose purpose, String intro, boolean matched, List<SkyLetterResponse> letters) {
}
