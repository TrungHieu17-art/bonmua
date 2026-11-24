package com.tthu3d.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.tthu3d.dto.AdminLetterResponse;
import com.tthu3d.exception.ApiException;
import com.tthu3d.model.Letter;
import com.tthu3d.model.LetterStatus;
import com.tthu3d.model.Role;
import com.tthu3d.model.User;
import com.tthu3d.repository.LetterRepository;
import com.tthu3d.repository.UserRepository;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;

@ExtendWith(MockitoExtension.class)
class AdminServiceTest {

    @Mock
    LetterRepository letters;
    @Mock
    UserRepository users;
    @InjectMocks
    AdminService service;

    private User user(String name) {
        User u = new User();
        u.setUsername(name);
        return u;
    }

    @Test
    void listAllLetters_attachesAuthorUsername() {
        User lan = user("lan");
        Letter l = new Letter();
        l.setAuthorId(lan.getId());
        l.setContent("chào");
        l.setStatus(LetterStatus.SENT);
        when(letters.findAllByOrderByCreatedAtDesc()).thenReturn(List.of(l));
        when(users.findAllById(any())).thenReturn(List.of(lan));

        List<AdminLetterResponse> result = service.listAllLetters();

        assertEquals(1, result.size());
        assertEquals("lan", result.get(0).authorUsername());
        assertEquals(LetterStatus.SENT, result.get(0).status());
    }

    @Test
    void listAllLetters_withDeletedAuthor_showsPlaceholder() {
        Letter l = new Letter();
        l.setAuthorId("ghost");
        l.setContent("mồ côi");
        when(letters.findAllByOrderByCreatedAtDesc()).thenReturn(List.of(l));
        when(users.findAllById(any())).thenReturn(List.of());

        assertEquals("(đã xóa)", service.listAllLetters().get(0).authorUsername());
    }

    @Test
    void setRole_updatesTargetUser() {
        User target = user("minh");
        when(users.findById(target.getId())).thenReturn(Optional.of(target));
        when(users.save(target)).thenReturn(target);

        User updated = service.setRole("admin-id", target.getId(), Role.MODERATOR);

        assertEquals(Role.MODERATOR, updated.getRole());
    }

    @Test
    void setRole_onSelf_isRejected() {
        ApiException ex = assertThrows(ApiException.class, () -> service.setRole("me", "me", Role.USER));
        assertEquals(HttpStatus.BAD_REQUEST, ex.getStatus());
        verify(users, never()).save(any());
    }

    @Test
    void setRole_unknownUser_isNotFound() {
        when(users.findById("nope")).thenReturn(Optional.empty());
        ApiException ex = assertThrows(ApiException.class, () -> service.setRole("admin-id", "nope", Role.USER));
        assertEquals(HttpStatus.NOT_FOUND, ex.getStatus());
    }
}
