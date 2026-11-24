package com.tthu3d.controller;

import com.tthu3d.config.AuthUser;
import com.tthu3d.dto.ApiResponse;
import com.tthu3d.dto.LetterRequest;
import com.tthu3d.dto.LetterResponse;
import com.tthu3d.dto.SkyLetterResponse;
import com.tthu3d.model.LetterPurpose;
import com.tthu3d.service.LetterService;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/letters")
public class LetterController {

    private final LetterService letterService;

    public LetterController(LetterService letterService) {
        this.letterService = letterService;
    }

    @PostMapping
    public ResponseEntity<ApiResponse<LetterResponse>> create(@AuthenticationPrincipal AuthUser me,
                                                              @Valid @RequestBody LetterRequest request) {
        LetterResponse body = LetterResponse.from(letterService.createDraft(me.id(), request.content(), request.purpose()));
        return ResponseEntity.status(201).body(ApiResponse.ok("Đã lưu thư nháp.", body));
    }

    @GetMapping("/mine")
    public ApiResponse<List<LetterResponse>> mine(@AuthenticationPrincipal AuthUser me) {
        return ApiResponse.ok("OK", letterService.listMine(me.id()).stream().map(LetterResponse::from).toList());
    }

    @PutMapping("/{id}")
    public ApiResponse<LetterResponse> update(@AuthenticationPrincipal AuthUser me, @PathVariable String id,
                                              @Valid @RequestBody LetterRequest request) {
        return ApiResponse.ok("Đã sửa thư.",
                LetterResponse.from(letterService.update(me.id(), id, request.content(), request.purpose())));
    }

    @DeleteMapping("/{id}")
    public ApiResponse<Void> delete(@AuthenticationPrincipal AuthUser me, @PathVariable String id) {
        letterService.delete(me.id(), id);
        return ApiResponse.ok("Đã xóa thư.");
    }

    @PostMapping("/{id}/send")
    public ApiResponse<LetterResponse> send(@AuthenticationPrincipal AuthUser me, @PathVariable String id) {
        return ApiResponse.ok("Thư đã bay lên không trung.", LetterResponse.from(letterService.send(me.id(), id)));
    }

    /** Công khai. Nếu có token hợp lệ thì loại thư của chính người mở; không có token thì lấy từ tất cả thư đã gửi. */
    @GetMapping("/sky")
    public ApiResponse<List<SkyLetterResponse>> sky(@AuthenticationPrincipal AuthUser me,
                                                    @RequestParam(required = false) LetterPurpose purpose,
                                                    @RequestParam(required = false) Integer size) {
        List<SkyLetterResponse> letters = letterService.sky(me == null ? null : me.id(), purpose, size).stream()
                .map(SkyLetterResponse::from).toList();
        return ApiResponse.ok("OK", letters);
    }
}
