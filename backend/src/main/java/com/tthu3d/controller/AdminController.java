package com.tthu3d.controller;

import com.tthu3d.config.AuthUser;
import com.tthu3d.dto.AdminLetterResponse;
import com.tthu3d.dto.ApiResponse;
import com.tthu3d.dto.RoleRequest;
import com.tthu3d.dto.UserResponse;
import com.tthu3d.service.AdminService;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Chỉ ADMIN (quy tắc ở SecurityConfig). Hiện tại: xem toàn hệ thống và gán role. */
@RestController
@RequestMapping("/admin")
public class AdminController {

    private final AdminService adminService;

    public AdminController(AdminService adminService) {
        this.adminService = adminService;
    }

    @GetMapping("/letters")
    public ApiResponse<List<AdminLetterResponse>> letters() {
        return ApiResponse.ok("OK", adminService.listAllLetters());
    }

    @GetMapping("/users")
    public ApiResponse<List<UserResponse>> users() {
        return ApiResponse.ok("OK", adminService.listUsers().stream().map(UserResponse::from).toList());
    }

    @PutMapping("/users/{id}/role")
    public ApiResponse<UserResponse> setRole(@AuthenticationPrincipal AuthUser me, @PathVariable String id,
                                             @Valid @RequestBody RoleRequest request) {
        return ApiResponse.ok("Đã đổi role.", UserResponse.from(adminService.setRole(me.id(), id, request.role())));
    }
}
