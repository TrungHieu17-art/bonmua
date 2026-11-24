package com.tthu3d.dto;

import com.tthu3d.model.Role;
import com.tthu3d.model.User;
import java.time.LocalDateTime;

public record UserResponse(String id, String username, Role role, LocalDateTime createdAt) {

    public static UserResponse from(User u) {
        return new UserResponse(u.getId(), u.getUsername(), u.getRole(), u.getCreatedAt());
    }
}
