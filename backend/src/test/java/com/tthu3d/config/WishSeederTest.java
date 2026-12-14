package com.tthu3d.config;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.tthu3d.model.Letter;
import com.tthu3d.model.LetterPurpose;
import com.tthu3d.model.LetterStatus;
import com.tthu3d.model.User;
import com.tthu3d.repository.LetterRepository;
import com.tthu3d.repository.UserRepository;
import java.util.EnumSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;

@ExtendWith(MockitoExtension.class)
class WishSeederTest {

    @Mock
    UserRepository users;
    @Mock
    LetterRepository letters;
    BCryptPasswordEncoder encoder = new BCryptPasswordEncoder();

    private User owner() {
        User u = new User();
        u.setUsername(WishSeeder.SYSTEM_USERNAME);
        u.setPasswordHash("x");
        return u;
    }

    @Test
    void seedsSixSentLetters_eachWithAVibe_andEveryPurposeIsCovered() {
        User owner = owner();
        when(users.findByUsernameIgnoreCase(WishSeeder.SYSTEM_USERNAME)).thenReturn(Optional.of(owner));
        when(letters.findByAuthorIdOrderByCreatedAtDesc(owner.getId())).thenReturn(List.of());

        new WishSeeder(users, letters, encoder, true).run(null);

        ArgumentCaptor<Letter> saved = ArgumentCaptor.forClass(Letter.class);
        verify(letters, times(6)).save(saved.capture());
        Set<LetterPurpose> purposes = EnumSet.noneOf(LetterPurpose.class);
        for (Letter l : saved.getAllValues()) {
            assertEquals(LetterStatus.SENT, l.getStatus());
            assertEquals(owner.getId(), l.getAuthorId());
            assertTrue(l.getPurpose() != null && l.getSentAt() != null);
            assertTrue(!l.getContent().contains("<"), "thư không được chứa HTML");
            purposes.add(l.getPurpose());
        }
        assertEquals(EnumSet.allOf(LetterPurpose.class), purposes, "mỗi tâm trạng của AI đều phải có ít nhất 1 thư");
    }

    @Test
    void isIdempotent_skipsLettersThatAlreadyExist() {
        User owner = owner();
        when(users.findByUsernameIgnoreCase(WishSeeder.SYSTEM_USERNAME)).thenReturn(Optional.of(owner));
        List<Letter> existing = WishSeeder.WISHES.stream().map(w -> {
            Letter l = new Letter();
            l.setContent(w.content());
            return l;
        }).toList();
        when(letters.findByAuthorIdOrderByCreatedAtDesc(owner.getId())).thenReturn(existing);

        new WishSeeder(users, letters, encoder, true).run(null);

        verify(letters, never()).save(any());
    }

    @Test
    void doesNothing_whenDisabled() {
        new WishSeeder(users, letters, encoder, false).run(null);
        verify(users, never()).save(any());
        verify(letters, never()).save(any());
    }
}
