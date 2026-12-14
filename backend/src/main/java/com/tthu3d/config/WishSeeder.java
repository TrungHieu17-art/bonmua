package com.tthu3d.config;

import com.tthu3d.model.Letter;
import com.tthu3d.model.LetterPurpose;
import com.tthu3d.model.LetterStatus;
import com.tthu3d.model.Role;
import com.tthu3d.model.User;
import com.tthu3d.repository.LetterRepository;
import com.tthu3d.repository.UserRepository;
import java.time.LocalDateTime;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

/**
 * Đưa 6 lời chúc do chính chủ dự án chuẩn bị vào CSDL dưới dạng thư ĐÃ GỬI, mỗi thư gắn một "vibe" (mục đích),
 * để Ông già Noel đọc được theo tâm trạng (mood → mục đích → thư) và để chạm phong thư cũng ra các thư này.
 * Idempotent: thư nào đã có (cùng nội dung của tài khoản hệ thống) thì bỏ qua, kể cả khi đã bị ẩn.
 * Tắt bằng app.seed.wishes=false (profile test tắt sẵn). Không tạo thư nào khác ngoài danh sách dưới đây.
 */
@Component
public class WishSeeder implements ApplicationRunner {

    private static final Logger LOG = LoggerFactory.getLogger(WishSeeder.class);
    static final String SYSTEM_USERNAME = "tram_thu";

    /** Lời chúc + vibe. Xuống dòng bằng \n (thư của người dùng luôn hiển thị dạng text, không có HTML). */
    record Wish(String content, LetterPurpose purpose) {
    }

    static final List<Wish> WISHES = List.of(
            new Wish("Chúc bạn xinh gái, học giỏi và sớm trở thành phiên bản mà mình theo đuổi", LetterPurpose.ENCOURAGE),
            new Wish("Hãy sống trọn vẹn mọi khoảnh khắc trong đời vì bạn xứng đáng với hạnh phúc mà mình theo đuổi", LetterPurpose.CELEBRATE),
            new Wish("Sự tiêu cực vô hình là điều không ai tránh khỏi, Because everyone's mood kept getting worse có phải bạn nên đi ngủ sớm hơn :))", LetterPurpose.COMFORT),
            new Wish("Mong bạn qua những phôi pha\nTìm trong gió cũ bài ca yên bình", LetterPurpose.COMFORT),
            new Wish("Sau một ngày đẫy việc\nChúc em tôi giấc lành!\nAnh vô cùng sung sướng\nNếu em mơ thấy anh.", LetterPurpose.COMPANY),
            new Wish("Mong cuộc đời nhẹ nhàng với bạn, và mong bạn dịu dàng hơn với cuộc đời", LetterPurpose.GRATITUDE));

    private final UserRepository users;
    private final LetterRepository letters;
    private final PasswordEncoder encoder;
    private final boolean enabled;

    public WishSeeder(UserRepository users, LetterRepository letters, PasswordEncoder encoder,
                      @Value("${app.seed.wishes:true}") boolean enabled) {
        this.users = users;
        this.letters = letters;
        this.encoder = encoder;
        this.enabled = enabled;
    }

    @Override
    public void run(ApplicationArguments args) {
        if (!enabled) {
            return;
        }
        User owner = users.findByUsernameIgnoreCase(SYSTEM_USERNAME).orElseGet(() -> {
            User u = new User();
            u.setUsername(SYSTEM_USERNAME);
            u.setPasswordHash(encoder.encode(UUID.randomUUID() + UUID.randomUUID().toString())); // không ai đăng nhập được
            u.setRole(Role.USER);
            return users.save(u);
        });
        Set<String> existing = new HashSet<>();
        letters.findByAuthorIdOrderByCreatedAtDesc(owner.getId()).forEach(l -> existing.add(l.getContent()));

        int added = 0;
        for (Wish w : WISHES) {
            if (existing.contains(w.content())) {
                continue;
            }
            Letter l = new Letter();
            l.setContent(w.content());
            l.setPurpose(w.purpose());
            l.setAuthorId(owner.getId());
            l.setStatus(LetterStatus.SENT);
            l.setSentAt(LocalDateTime.now());
            letters.save(l);
            added++;
        }
        if (added > 0) {
            LOG.info("Đã thêm {} lời chúc có sẵn (gắn vibe) vào thư đã gửi.", added);
        }
    }
}
