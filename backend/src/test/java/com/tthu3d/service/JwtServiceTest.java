package com.tthu3d.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.tthu3d.config.AuthUser;
import com.tthu3d.model.Role;
import com.tthu3d.model.User;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import java.nio.charset.StandardCharsets;
import java.util.Date;
import javax.crypto.SecretKey;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;

class JwtServiceTest {

    private static final String SECRET = "unit-test-secret-unit-test-secret-1234567";

    private final JwtService jwt = new JwtService(SECRET, 24);

    private User user(Role role) {
        User u = new User();
        u.setUsername("lan");
        u.setRole(role);
        return u;
    }

    @ParameterizedTest
    @EnumSource(Role.class)
    void roundTrip_preservesIdUsernameAndRole(Role role) {
        User u = user(role);
        AuthUser parsed = jwt.parse(jwt.generate(u)).orElseThrow();
        assertEquals(u.getId(), parsed.id());
        assertEquals("lan", parsed.username());
        assertEquals(role, parsed.role());
    }

    @Test
    void expiredToken_isRejected() {
        JwtService alreadyExpired = new JwtService(SECRET, -1);
        assertTrue(jwt.parse(alreadyExpired.generate(user(Role.USER))).isEmpty());
    }

    @Test
    void tokenSignedWithAnotherKey_isRejected() {
        JwtService other = new JwtService("a-completely-different-secret-key-9999999", 24);
        assertTrue(jwt.parse(other.generate(user(Role.ADMIN))).isEmpty());
    }

    @Test
    void tamperedPayload_isRejected() {
        String token = jwt.generate(user(Role.USER));
        String[] parts = token.split("\\.");
        // đổi 1 ký tự trong payload nhưng giữ nguyên chữ ký → chữ ký không còn khớp
        char[] payload = parts[1].toCharArray();
        payload[5] = payload[5] == 'A' ? 'B' : 'A';
        assertTrue(jwt.parse(parts[0] + "." + new String(payload) + "." + parts[2]).isEmpty());
    }

    @Test
    void tokenWithUnknownRoleClaim_isRejected() {
        SecretKey key = Keys.hmacShaKeyFor(SECRET.getBytes(StandardCharsets.UTF_8));
        String token = Jwts.builder()
                .subject("id-1")
                .claim("username", "lan")
                .claim("role", "SUPERUSER")
                .expiration(new Date(System.currentTimeMillis() + 60_000))
                .signWith(key)
                .compact();
        assertTrue(jwt.parse(token).isEmpty());
    }

    @Test
    void garbageAndBlankInput_areRejectedWithoutThrowing() {
        assertTrue(jwt.parse("").isEmpty());
        assertTrue(jwt.parse("not-a-jwt").isEmpty());
        assertTrue(jwt.parse("a.b.c").isEmpty());
    }

    @Test
    void secretShorterThan32Bytes_failsFast() {
        assertThrows(IllegalStateException.class, () -> new JwtService("too-short", 24));
    }
}
