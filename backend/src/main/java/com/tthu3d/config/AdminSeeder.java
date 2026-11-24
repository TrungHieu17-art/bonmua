package com.tthu3d.config;

import com.tthu3d.model.Role;
import com.tthu3d.model.User;
import com.tthu3d.repository.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

/** Tạo tài khoản ADMIN lúc khởi động nếu chưa có (idempotent). Tài khoản admin đã tồn tại thì không bị sửa. */
@Component
public class AdminSeeder implements ApplicationRunner {

    private static final Logger LOG = LoggerFactory.getLogger(AdminSeeder.class);
    private static final String DEFAULT_PASSWORD = "admin12345";

    private final UserRepository users;
    private final PasswordEncoder encoder;
    private final String username;
    private final String password;

    public AdminSeeder(UserRepository users, PasswordEncoder encoder,
                       @Value("${app.admin.username}") String username,
                       @Value("${app.admin.password}") String password) {
        this.users = users;
        this.encoder = encoder;
        this.username = username;
        this.password = password;
    }

    @Override
    public void run(ApplicationArguments args) {
        if (users.existsByUsernameIgnoreCase(username)) {
            return;
        }
        User admin = new User();
        admin.setUsername(username);
        admin.setPasswordHash(encoder.encode(password));
        admin.setRole(Role.ADMIN);
        users.save(admin);
        LOG.info("Đã tạo tài khoản admin '{}'.", username);
        if (DEFAULT_PASSWORD.equals(password)) {
            LOG.warn("Admin đang dùng mật khẩu mặc định. Hãy đặt biến môi trường ADMIN_PASSWORD khi deploy.");
        }
    }
}
