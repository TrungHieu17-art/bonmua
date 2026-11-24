package com.tthu3d.controller;

import com.tthu3d.dto.ApiResponse;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class HealthController {

    /** Kiểm tra nhanh backend có đang chạy không. */
    @GetMapping("/health")
    public ApiResponse<Void> health() {
        return ApiResponse.ok("ok");
    }
}
