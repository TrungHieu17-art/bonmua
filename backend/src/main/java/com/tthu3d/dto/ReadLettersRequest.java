package com.tthu3d.dto;

import com.tthu3d.model.LetterPurpose;
import jakarta.validation.constraints.Size;

/** Người chơi bấm một tâm trạng có sẵn ({@code purpose}) và/hoặc tự kể bằng lời ({@code mood}). Cần ít nhất một trong hai. */
public record ReadLettersRequest(
        LetterPurpose purpose,

        @Size(max = 200, message = "Hãy kể ngắn gọn thôi nhé (tối đa 200 ký tự).")
        String mood) {
}
