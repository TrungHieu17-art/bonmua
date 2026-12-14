-- Schema tối giản cho dự án "Trạm gửi lời nhắn".
-- CSDL mục tiêu: PostgreSQL / Neon.
-- ID dùng varchar(36) để tương thích với Java hiện tại đang lưu UUID dưới dạng String.
-- Chạy file này một lần trên database mới trước khi đặt JPA_DDL_AUTO=validate.

CREATE TABLE IF NOT EXISTS app_user (
    id              varchar(36)  NOT NULL,
    username        varchar(30)  NOT NULL,
    password_hash   varchar(255) NOT NULL,
    role            varchar(20)  NOT NULL DEFAULT 'USER',
    created_at      timestamp    NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT pk_app_user PRIMARY KEY (id),
    CONSTRAINT ck_app_user_role CHECK (role IN ('USER', 'ADMIN', 'MODERATOR'))
);

-- Username không phân biệt hoa thường, khớp với logic existsByUsernameIgnoreCase().
CREATE UNIQUE INDEX IF NOT EXISTS ux_app_user_username_lower
    ON app_user (LOWER(username));

CREATE TABLE IF NOT EXISTS letter (
    id               varchar(36)  NOT NULL,
    content          varchar(500) NOT NULL,
    purpose          varchar(20)  NOT NULL,
    status           varchar(20)  NOT NULL DEFAULT 'DRAFT',
    author_id        varchar(36)  NOT NULL,
    moderation_note  varchar(200),
    created_at       timestamp    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at       timestamp    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    sent_at          timestamp,

    CONSTRAINT pk_letter PRIMARY KEY (id),
    CONSTRAINT fk_letter_author
        FOREIGN KEY (author_id) REFERENCES app_user (id),
    CONSTRAINT ck_letter_status CHECK (status IN ('DRAFT', 'SENT', 'HIDDEN')),
    CONSTRAINT ck_letter_purpose CHECK (
        purpose IN ('ENCOURAGE', 'COMFORT', 'COMPANY', 'CELEBRATE', 'GRATITUDE')
    ),
    CONSTRAINT ck_letter_sent_time CHECK (
        (status = 'DRAFT' AND sent_at IS NULL)
        OR (status IN ('SENT', 'HIDDEN') AND sent_at IS NOT NULL)
    )
);

CREATE INDEX IF NOT EXISTS ix_letter_author_id
    ON letter (author_id);

CREATE INDEX IF NOT EXISTS ix_letter_status_created_at
    ON letter (status, created_at DESC);

CREATE INDEX IF NOT EXISTS ix_letter_purpose_status
    ON letter (purpose, status);
