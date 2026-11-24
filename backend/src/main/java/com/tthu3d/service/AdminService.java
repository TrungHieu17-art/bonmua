package com.tthu3d.service;

import com.tthu3d.dto.AdminLetterResponse;
import com.tthu3d.exception.ApiException;
import com.tthu3d.model.Letter;
import com.tthu3d.model.Role;
import com.tthu3d.model.User;
import com.tthu3d.repository.LetterRepository;
import com.tthu3d.repository.UserRepository;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;

/** ADMIN: xem toàn bộ hệ thống (mọi thư kèm tên người gửi, mọi tài khoản) và gán role. */
@Service
public class AdminService {

    private final LetterRepository letters;
    private final UserRepository users;

    public AdminService(LetterRepository letters, UserRepository users) {
        this.letters = letters;
        this.users = users;
    }

    public List<AdminLetterResponse> listAllLetters() {
        List<Letter> all = letters.findAllByOrderByCreatedAtDesc();
        Map<String, String> names = users.findAllById(all.stream().map(Letter::getAuthorId).distinct().toList())
                .stream().collect(Collectors.toMap(User::getId, User::getUsername));
        return all.stream()
                .map(l -> AdminLetterResponse.from(l, names.getOrDefault(l.getAuthorId(), "(đã xóa)")))
                .toList();
    }

    public List<User> listUsers() {
        return users.findAllByOrderByCreatedAtAsc();
    }

    public User setRole(String actingAdminId, String userId, Role role) {
        if (actingAdminId.equals(userId)) {
            throw ApiException.badRequest("Không thể tự đổi role của chính mình.");
        }
        User user = users.findById(userId).orElseThrow(() -> ApiException.notFound("Không tìm thấy người dùng."));
        user.setRole(role);
        return users.save(user);
    }
}
