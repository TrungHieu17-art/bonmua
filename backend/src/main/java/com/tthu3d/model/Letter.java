package com.tthu3d.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import java.time.LocalDateTime;
import java.util.UUID;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * Một bức thư. {@code authorId} chỉ dùng nội bộ (kiểm tra quyền sửa/xóa, admin xem);
 * nó KHÔNG được đưa vào bất kỳ response công khai nào.
 */
@Entity
@Table(name = "letter")
@Getter
@Setter
@NoArgsConstructor
public class Letter {

    @Id
    private String id = UUID.randomUUID().toString();

    @Column(nullable = false, length = 500)
    private String content;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private LetterStatus status = LetterStatus.DRAFT;

    /** Mục đích thư. Cho phép null ở mức CSDL chỉ để không vỡ dữ liệu cũ; API luôn bắt buộc khi tạo/sửa. */
    @Enumerated(EnumType.STRING)
    @Column(length = 20)
    private LetterPurpose purpose;

    @Column(name = "author_id", nullable = false)
    private String authorId;

    @Column(name = "moderation_note", length = 200)
    private String moderationNote;

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt = LocalDateTime.now();

    @Column(name = "updated_at", nullable = false)
    private LocalDateTime updatedAt = LocalDateTime.now();

    @Column(name = "sent_at")
    private LocalDateTime sentAt;

    @PreUpdate
    void touch() {
        this.updatedAt = LocalDateTime.now();
    }
}
