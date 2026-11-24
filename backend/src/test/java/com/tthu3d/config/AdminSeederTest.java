package com.tthu3d.config;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.tthu3d.model.Role;
import com.tthu3d.model.User;
import com.tthu3d.repository.UserRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;

@ExtendWith(MockitoExtension.class)
class AdminSeederTest {

    @Mock
    UserRepository users;
    BCryptPasswordEncoder encoder = new BCryptPasswordEncoder();

    @Test
    void createsAdminWithHashedPassword_whenMissing() {
        when(users.existsByUsernameIgnoreCase("boss")).thenReturn(false);
        new AdminSeeder(users, encoder, "boss", "s3cret-pass").run(null);

        ArgumentCaptor<User> saved = ArgumentCaptor.forClass(User.class);
        verify(users).save(saved.capture());
        assertEquals("boss", saved.getValue().getUsername());
        assertEquals(Role.ADMIN, saved.getValue().getRole());
        assertTrue(encoder.matches("s3cret-pass", saved.getValue().getPasswordHash()));
    }

    @Test
    void doesNothing_whenAdminAlreadyExists() {
        when(users.existsByUsernameIgnoreCase("boss")).thenReturn(true);
        new AdminSeeder(users, encoder, "boss", "s3cret-pass").run(null);
        verify(users, never()).save(any());
    }
}
