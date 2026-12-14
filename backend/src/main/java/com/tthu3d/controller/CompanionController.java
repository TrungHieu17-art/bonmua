package com.tthu3d.controller;

import com.tthu3d.config.AuthUser;
import com.tthu3d.dto.ApiResponse;
import com.tthu3d.dto.CompanionOptions;
import com.tthu3d.dto.CompanionReply;
import com.tthu3d.dto.ReadLettersRequest;
import com.tthu3d.dto.SpeakRequest;
import com.tthu3d.exception.ApiException;
import com.tthu3d.service.CompanionService;
import com.tthu3d.service.RateLimiter;
import com.tthu3d.service.SpeechService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** AI Ông già Noel. Công khai (chưa đăng nhập vẫn nghe được), nhưng giới hạn tần suất theo IP để bảo vệ API key. */
@RestController
@RequestMapping("/companion")
public class CompanionController {

    private final CompanionService companionService;
    private final RateLimiter rateLimiter;
    private final SpeechService speechService;

    public CompanionController(CompanionService companionService, RateLimiter rateLimiter, SpeechService speechService) {
        this.companionService = companionService;
        this.rateLimiter = rateLimiter;
        this.speechService = speechService;
    }

    @GetMapping("/options")
    public ApiResponse<CompanionOptions> options() {
        return ApiResponse.ok("OK", companionService.options());
    }

    @PostMapping("/read-letters")
    public ApiResponse<CompanionReply> readLetters(@AuthenticationPrincipal AuthUser me,
                                                   @Valid @RequestBody ReadLettersRequest request,
                                                   HttpServletRequest http) {
        // Lưu ý: dùng IP trực tiếp. Khi deploy sau reverse proxy cần cấu hình forward-headers để lấy đúng IP người dùng.
        if (!rateLimiter.tryAcquire(http.getRemoteAddr())) {
            throw ApiException.tooManyRequests("Bạn hỏi nhanh quá, Ông già Noel cần nghỉ một chút. Thử lại sau vài phút nhé.");
        }
        return ApiResponse.ok("OK", companionService.readLetters(me == null ? null : me.id(), request.purpose(), request.mood()));
    }

    /** Đọc văn bản thành MP3 bằng Azure Speech. 503 nếu chưa cấu hình key (frontend dùng giọng trình duyệt thay thế). */
    @PostMapping("/speak")
    public ResponseEntity<byte[]> speak(@Valid @RequestBody SpeakRequest request, HttpServletRequest http) {
        if (!speechService.enabled()) {
            throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "Chưa bật giọng đọc trên máy chủ.");
        }
        if (!speechService.tryAcquire(http.getRemoteAddr())) {
            throw ApiException.tooManyRequests("Bạn nghe nhiều quá, Ông già Noel cần nghỉ giọng một chút. Thử lại sau vài phút nhé.");
        }
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType("audio/mpeg"))
                .body(speechService.synthesize(request.text()));
    }
}
