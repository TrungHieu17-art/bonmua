package com.tthu3d.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record HideRequest(
        @NotBlank(message = "Cần ghi lý do ẩn thư.")
        @Size(max = 200, message = "Lý do tối đa 200 ký tự.")
        String reason) {
}
