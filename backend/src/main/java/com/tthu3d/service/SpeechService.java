package com.tthu3d.service;

import com.tthu3d.exception.ApiException;
import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Duration;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

/**
 * Giọng đọc của Ông già Noel qua Azure Speech (REST, không cần SDK). Chưa đặt AZURE_SPEECH_KEY → {@link #enabled()} = false
 * và frontend tự quay về giọng đọc của trình duyệt. API key chỉ nằm ở backend.
 * Giọng/tốc độ/cao độ chỉnh bằng biến môi trường (xem application.properties).
 */
@Service
public class SpeechService {

    private static final Logger log = LoggerFactory.getLogger(SpeechService.class);
    static final String OUTPUT_FORMAT = "audio-24khz-48kbitrate-mono-mp3";

    private final String key;
    private final URI endpoint;
    private final String voice;
    private final String rate;
    private final String pitch;
    private final int timeoutSeconds;
    private final RateLimiter rateLimiter;
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();

    @Autowired
    public SpeechService(@Value("${app.speech.key:}") String key,
                         @Value("${app.speech.region:southeastasia}") String region,
                         @Value("${app.speech.endpoint:}") String endpoint,
                         @Value("${app.speech.voice:vi-VN-HoaiMyNeural}") String voice,
                         @Value("${app.speech.rate:-15%}") String rate,
                         @Value("${app.speech.pitch:-2%}") String pitch,
                         @Value("${app.speech.timeout-seconds:10}") int timeoutSeconds,
                         @Value("${app.speech.rate-limit-max:60}") int rateLimitMax) {
        this.key = key == null ? "" : key.trim();
        this.endpoint = URI.create(endpoint == null || endpoint.isBlank()
                ? "https://" + region.trim() + ".tts.speech.microsoft.com/cognitiveservices/v1"
                : endpoint.trim());
        this.voice = voice;
        this.rate = rate;
        this.pitch = pitch;
        this.timeoutSeconds = timeoutSeconds;
        this.rateLimiter = new RateLimiter(rateLimitMax, Duration.ofMinutes(10), Clock.systemUTC());
        if (enabled()) log.info("Ông già Noel dùng giọng Azure '{}' ({}).", voice, this.endpoint.getHost());
        else log.info("Ông già Noel dùng giọng trình duyệt (chưa đặt AZURE_SPEECH_KEY).");
    }

    public boolean enabled() {
        return !key.isEmpty();
    }

    /** @return true nếu {@code clientKey} (IP) còn lượt đọc trong cửa sổ giới hạn. */
    public boolean tryAcquire(String clientKey) {
        return rateLimiter.tryAcquire(clientKey);
    }

    /** Đọc {@code text} thành MP3. Ném 503 nếu chưa cấu hình, 502 nếu Azure lỗi. */
    public byte[] synthesize(String text) {
        if (!enabled()) {
            throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "Chưa bật giọng đọc trên máy chủ.");
        }
        HttpRequest request = HttpRequest.newBuilder(endpoint)
                .timeout(Duration.ofSeconds(timeoutSeconds))
                .header("Ocp-Apim-Subscription-Key", key)
                .header("Content-Type", "application/ssml+xml")
                .header("X-Microsoft-OutputFormat", OUTPUT_FORMAT)
                .header("User-Agent", "tthu3d")
                .POST(HttpRequest.BodyPublishers.ofString(buildSsml(text), StandardCharsets.UTF_8))
                .build();
        try {
            HttpResponse<byte[]> res = http.send(request, HttpResponse.BodyHandlers.ofByteArray());
            if (res.statusCode() != 200 || res.body().length == 0) {
                log.warn("Azure Speech trả về HTTP {}", res.statusCode());
                throw new ApiException(HttpStatus.BAD_GATEWAY, "Dịch vụ giọng đọc đang bận, thử lại sau nhé.");
            }
            return res.body();
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new ApiException(HttpStatus.BAD_GATEWAY, "Dịch vụ giọng đọc bị gián đoạn.");
        } catch (IOException e) {
            log.warn("Không gọi được Azure Speech: {}", e.toString());
            throw new ApiException(HttpStatus.BAD_GATEWAY, "Không kết nối được dịch vụ giọng đọc.");
        }
    }

    String buildSsml(String text) {
        return "<speak version='1.0' xml:lang='vi-VN' xmlns='http://www.w3.org/2001/10/synthesis'>"
                + "<voice name='" + escape(voice) + "'>"
                + "<prosody rate='" + escape(rate) + "' pitch='" + escape(pitch) + "'>" + escape(text) + "</prosody>"
                + "</voice></speak>";
    }

    /** Nội dung thư là của người dùng → bắt buộc escape XML để không chèn được thẻ SSML. */
    static String escape(String s) {
        return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace("'", "&apos;").replace("\"", "&quot;");
    }
}
