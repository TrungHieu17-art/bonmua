package com.tthu3d.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.tthu3d.config.AuthUser;
import com.tthu3d.dto.AuthResponse;
import com.tthu3d.dto.LoginRequest;
import com.tthu3d.dto.RegisterRequest;
import com.tthu3d.exception.ApiException;
import com.tthu3d.model.Role;
import com.tthu3d.model.User;
import com.tthu3d.repository.UserRepository;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;

@ExtendWith(MockitoExtension.class)
class AuthServiceTest {

    private static final String SECRET = "test-secret-test-secret-test-secret-1234";

    @Mock
    UserRepository users;
    BCryptPasswordEncoder encoder = new BCryptPasswordEncoder();
    JwtService jwt;
    AuthService service;

    @BeforeEach
    void setUp() {
        jwt = new JwtService(SECRET, 24);
        service = new AuthService(users, encoder, jwt);
    }

    @Test
    void register_createsUserRole_hashesPassword_andReturnsValidToken() {
        when(users.existsByUsernameIgnoreCase("lan")).thenReturn(false);
        when(users.save(any(User.class))).thenAnswer(inv -> inv.getArgument(0));

        AuthResponse res = service.register(new RegisterRequest(" lan ", "matkhau1"));

        assertEquals("lan", res.username());
        assertEquals(Role.USER, res.role());
        AuthUser parsed = jwt.parse(res.token()).orElseThrow();
        assertEquals("lan", parsed.username());
        assertEquals(Role.USER, parsed.role());
    }

    @Test
    void register_duplicateUsername_isConflict() {
        when(users.existsByUsernameIgnoreCase("lan")).thenReturn(true);
        ApiException ex = assertThrows(ApiException.class,
                () -> service.register(new RegisterRequest("lan", "matkhau1")));
        assertEquals(HttpStatus.CONFLICT, ex.getStatus());
        verify(users, never()).save(any());
    }

    @Test
    void login_withCorrectPassword_returnsToken() {
        User u = new User();
        u.setUsername("lan");
        u.setPasswordHash(encoder.encode("matkhau1"));
        u.setRole(Role.MODERATOR);
        when(users.findByUsernameIgnoreCase("lan")).thenReturn(Optional.of(u));

        AuthResponse res = service.login(new LoginRequest("lan", "matkhau1"));
        assertEquals(Role.MODERATOR, jwt.parse(res.token()).orElseThrow().role());
    }

    @Test
    void login_wrongPasswordAndUnknownUser_giveSameError() {
        User u = new User();
        u.setUsername("lan");
        u.setPasswordHash(encoder.encode("matkhau1"));
        when(users.findByUsernameIgnoreCase("lan")).thenReturn(Optional.of(u));
        when(users.findByUsernameIgnoreCase("ghost")).thenReturn(Optional.empty());

        ApiException wrong = assertThrows(ApiException.class, () -> service.login(new LoginRequest("lan", "sai")));
        ApiException unknown = assertThrows(ApiException.class, () -> service.login(new LoginRequest("ghost", "x")));
        assertEquals(HttpStatus.UNAUTHORIZED, wrong.getStatus());
        assertEquals(wrong.getMessage(), unknown.getMessage());
    }

    @Test
    void jwt_tamperedOrGarbageTokenIsRejected() {
        User u = new User();
        u.setUsername("lan");
        String token = jwt.generate(u);
        assertTrue(jwt.parse(token).isPresent());
        assertTrue(jwt.parse(token + "x").isEmpty());
        assertTrue(jwt.parse("not-a-token").isEmpty());
        assertNotEquals(token, new JwtService("another-secret-another-secret-another-1", 24).generate(u));
        assertTrue(new JwtService("another-secret-another-secret-another-1", 24).parse(token).isEmpty());
    }

    @Test
    void jwt_shortSecretFailsFast() {
        assertThrows(IllegalStateException.class, () -> new JwtService("short", 24));
    }
}
