package com.tthu3d.config;

import com.tthu3d.model.Role;

/** Người dùng đang đăng nhập, lấy từ JWT. Controller nhận bằng {@code @AuthenticationPrincipal AuthUser me}. */
public record AuthUser(String id, String username, Role role) {
}
