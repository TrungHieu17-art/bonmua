package com.tthu3d.service;

import com.tthu3d.dto.AuthResponse;
import com.tthu3d.dto.LoginRequest;
import com.tthu3d.dto.RegisterRequest;
import com.tthu3d.exception.ApiException;
import com.tthu3d.model.Role;
import com.tthu3d.model.User;
import com.tthu3d.repository.UserRepository;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

@Service
public class AuthService {

    private final UserRepository users;
    private final PasswordEncoder encoder;
    private final JwtService jwtService;

    public AuthService(UserRepository users, PasswordEncoder encoder, JwtService jwtService) {
        this.users = users;
        this.encoder = encoder;
        this.jwtService = jwtService;
    }

    /** Đăng ký luôn tạo role USER (không cho tự chọn role) và đăng nhập luôn cho người dùng. */
    public AuthResponse register(RegisterRequest request) {
        String username = request.username().trim();
        if (users.existsByUsernameIgnoreCase(username)) {
            throw ApiException.conflict("Tên đăng nhập đã tồn tại.");
        }
        User user = new User();
        user.setUsername(username);
        user.setPasswordHash(encoder.encode(request.password()));
        user.setRole(Role.USER);
        users.save(user);
        return toAuthResponse(user);
    }

    public AuthResponse login(LoginRequest request) {
        // Cùng một thông báo cho "không có user" và "sai mật khẩu" để không lộ tài khoản nào tồn tại.
        User user = users.findByUsernameIgnoreCase(request.username().trim())
                .filter(u -> encoder.matches(request.password(), u.getPasswordHash()))
                .orElseThrow(() -> ApiException.unauthorized("Sai tên đăng nhập hoặc mật khẩu."));
        return toAuthResponse(user);
    }

    private AuthResponse toAuthResponse(User user) {
        return new AuthResponse(jwtService.generate(user), user.getUsername(), user.getRole());
    }
}
