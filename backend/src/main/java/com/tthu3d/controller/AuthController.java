package com.tthu3d.controller;

import com.tthu3d.config.AuthUser;
import com.tthu3d.dto.ApiResponse;
import com.tthu3d.dto.AuthResponse;
import com.tthu3d.dto.LoginRequest;
import com.tthu3d.dto.RegisterRequest;
import com.tthu3d.service.AuthService;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/auth")
public class AuthController {

    private final AuthService authService;

    public AuthController(AuthService authService) {
        this.authService = authService;
    }

    @PostMapping("/register")
    public ResponseEntity<ApiResponse<AuthResponse>> register(@Valid @RequestBody RegisterRequest request) {
        return ResponseEntity.status(201).body(ApiResponse.ok("Đăng ký thành công.", authService.register(request)));
    }

    @PostMapping("/login")
    public ApiResponse<AuthResponse> login(@Valid @RequestBody LoginRequest request) {
        return ApiResponse.ok("Đăng nhập thành công.", authService.login(request));
    }

    /** Frontend gọi để kiểm tra token còn dùng được không và biết role hiện tại. */
    @GetMapping("/me")
    public ApiResponse<AuthUser> me(@AuthenticationPrincipal AuthUser me) {
        return ApiResponse.ok("OK", me);
    }
}
