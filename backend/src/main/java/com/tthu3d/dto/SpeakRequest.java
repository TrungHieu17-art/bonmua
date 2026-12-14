package com.tthu3d.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** Văn bản cần đọc thành tiếng (một bức thư hoặc câu của Ông già Noel). */
public record SpeakRequest(
        @NotBlank(message = "Không có gì để đọc.")
        @Size(max = 600, message = "Đoạn đọc quá dài (tối đa 600 ký tự).")
        String text) {
}
