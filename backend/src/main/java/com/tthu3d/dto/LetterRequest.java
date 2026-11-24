package com.tthu3d.dto;

import com.tthu3d.model.LetterPurpose;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record LetterRequest(
        @NotBlank(message = "Nội dung thư không được để trống.")
        @Size(max = 500, message = "Thư tối đa 500 ký tự.")
        String content,

        @NotNull(message = "Hãy chọn mục đích của thư.")
        LetterPurpose purpose) {
}
