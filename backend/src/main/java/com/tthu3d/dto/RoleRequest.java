package com.tthu3d.dto;

import com.tthu3d.model.Role;
import jakarta.validation.constraints.NotNull;

public record RoleRequest(@NotNull(message = "Cần chọn role.") Role role) {
}
