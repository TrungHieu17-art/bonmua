package com.tthu3d.controller;

import com.tthu3d.dto.ApiResponse;
import com.tthu3d.dto.HideRequest;
import com.tthu3d.dto.ModerationLetterResponse;
import com.tthu3d.service.ModerationService;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Dành cho MODERATOR và ADMIN (quy tắc ở SecurityConfig). */
@RestController
@RequestMapping("/moderation/letters")
public class ModerationController {

    private final ModerationService moderationService;

    public ModerationController(ModerationService moderationService) {
        this.moderationService = moderationService;
    }

    @GetMapping
    public ApiResponse<List<ModerationLetterResponse>> list() {
        return ApiResponse.ok("OK", moderationService.listSentAndHidden().stream()
                .map(ModerationLetterResponse::from).toList());
    }

    @PutMapping("/{id}/hide")
    public ApiResponse<ModerationLetterResponse> hide(@PathVariable String id, @Valid @RequestBody HideRequest request) {
        return ApiResponse.ok("Đã ẩn thư.", ModerationLetterResponse.from(moderationService.hide(id, request.reason())));
    }

    @PutMapping("/{id}/restore")
    public ApiResponse<ModerationLetterResponse> restore(@PathVariable String id) {
        return ApiResponse.ok("Đã khôi phục thư.", ModerationLetterResponse.from(moderationService.restore(id)));
    }
}
