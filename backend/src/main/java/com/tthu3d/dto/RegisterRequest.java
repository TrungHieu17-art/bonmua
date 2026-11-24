package com.tthu3d.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record RegisterRequest(
        @NotBlank(message = "Tên đăng nhập không được để trống.")
        @Size(min = 3, max = 30, message = "Tên đăng nhập dài 3–30 ký tự.")
        @Pattern(regexp = "^[A-Za-z0-9_]*$", message = "Tên đăng nhập chỉ gồm chữ, số và dấu gạch dưới.")
        String username,

        @NotBlank(message = "Mật khẩu không được để trống.")
        @Size(min = 6, max = 72, message = "Mật khẩu dài 6–72 ký tự.")
        String password) {
}
