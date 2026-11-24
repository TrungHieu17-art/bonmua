package com.tthu3d.service;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import org.junit.jupiter.api.Test;

class RateLimiterTest {

    /** Đồng hồ giả để tua thời gian mà không phải chờ. */
    private static final class MutableClock extends Clock {
        private Instant now = Instant.parse("2026-01-01T00:00:00Z");

        void advance(Duration d) {
            now = now.plus(d);
        }

        @Override
        public java.time.ZoneId getZone() {
            return ZoneOffset.UTC;
        }

        @Override
        public Clock withZone(java.time.ZoneId zone) {
            return this;
        }

        @Override
        public Instant instant() {
            return now;
        }
    }

    @Test
    void allowsUpToTheLimit_thenBlocks() {
        RateLimiter limiter = new RateLimiter(3, Duration.ofMinutes(10), new MutableClock());
        assertTrue(limiter.tryAcquire("ip"));
        assertTrue(limiter.tryAcquire("ip"));
        assertTrue(limiter.tryAcquire("ip"));
        assertFalse(limiter.tryAcquire("ip"));
        assertFalse(limiter.tryAcquire("ip"));
    }

    @Test
    void eachKeyHasItsOwnBudget() {
        RateLimiter limiter = new RateLimiter(1, Duration.ofMinutes(10), new MutableClock());
        assertTrue(limiter.tryAcquire("a"));
        assertFalse(limiter.tryAcquire("a"));
        assertTrue(limiter.tryAcquire("b"));
    }

    @Test
    void budgetRecoversAfterTheWindowPasses() {
        MutableClock clock = new MutableClock();
        RateLimiter limiter = new RateLimiter(2, Duration.ofMinutes(10), clock);
        assertTrue(limiter.tryAcquire("ip"));
        assertTrue(limiter.tryAcquire("ip"));
        assertFalse(limiter.tryAcquire("ip"));

        clock.advance(Duration.ofMinutes(9));
        assertFalse(limiter.tryAcquire("ip")); // vẫn trong cửa sổ

        clock.advance(Duration.ofMinutes(2)); // tổng 11 phút
        assertTrue(limiter.tryAcquire("ip"));
    }

    @Test
    void blockedAttemptsDoNotExtendTheBlock() {
        MutableClock clock = new MutableClock();
        RateLimiter limiter = new RateLimiter(1, Duration.ofMinutes(10), clock);
        assertTrue(limiter.tryAcquire("ip"));
        for (int i = 0; i < 5; i++) {
            clock.advance(Duration.ofMinutes(1));
            assertFalse(limiter.tryAcquire("ip"));
        }
        clock.advance(Duration.ofMinutes(6)); // tổng 11 phút kể từ lượt được phép duy nhất
        assertTrue(limiter.tryAcquire("ip"));
    }
}
