package com.tthu3d.dto;

import com.tthu3d.model.Role;

public record AuthResponse(String token, String username, Role role) {
}
