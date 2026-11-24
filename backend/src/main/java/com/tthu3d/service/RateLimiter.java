package com.tthu3d.service;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * Giới hạn tần suất kiểu cửa sổ trượt, theo khoá (IP). Bảo vệ API key Claude khỏi bị gọi dồn dập vì endpoint
 * /companion/** là công khai. Lưu trong bộ nhớ → chỉ đúng với 1 instance (đủ cho đồ án; nhiều instance thì đưa sang Redis).
 */
@Component
public class RateLimiter {

    private final int maxRequests;
    private final Duration window;
    private final Clock clock;
    private final Map<String, Deque<Instant>> hits = new ConcurrentHashMap<>();

    @Autowired
    public RateLimiter(@Value("${app.companion.rate-limit-max:20}") int maxRequests) {
        this(maxRequests, Duration.ofMinutes(10), Clock.systemUTC());
    }

    RateLimiter(int maxRequests, Duration window, Clock clock) {
        this.maxRequests = maxRequests;
        this.window = window;
        this.clock = clock;
    }

    /** @return true nếu {@code key} còn lượt (và ghi nhận 1 lượt); false nếu đã vượt giới hạn trong cửa sổ. */
    public boolean tryAcquire(String key) {
        Instant now = clock.instant();
        Instant cutoff = now.minus(window);
        boolean allowed = true;
        Deque<Instant> deque = hits.computeIfAbsent(key, k -> new ArrayDeque<>());
        synchronized (deque) {
            while (!deque.isEmpty() && deque.peekFirst().isBefore(cutoff)) {
                deque.pollFirst();
            }
            if (deque.size() >= maxRequests) {
                allowed = false;
            } else {
                deque.addLast(now);
            }
        }
        if (hits.size() > 10_000) { // tránh phình bộ nhớ nếu bị quét từ rất nhiều IP
            hits.entrySet().removeIf(e -> {
                synchronized (e.getValue()) {
                    return e.getValue().isEmpty() || e.getValue().peekLast().isBefore(cutoff);
                }
            });
        }
        return allowed;
    }
}
