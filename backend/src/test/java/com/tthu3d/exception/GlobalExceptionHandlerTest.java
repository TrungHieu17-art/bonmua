package com.tthu3d.exception;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.tthu3d.dto.ApiResponse;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;

class GlobalExceptionHandlerTest {

    private final GlobalExceptionHandler handler = new GlobalExceptionHandler();

    @ParameterizedTest
    @CsvSource({"400,BAD_REQUEST", "401,UNAUTHORIZED", "403,FORBIDDEN", "404,NOT_FOUND", "409,CONFLICT"})
    void apiException_mapsToItsOwnStatusAndMessage(int code, String name) {
        ApiException ex = new ApiException(HttpStatus.valueOf(name), "lỗi " + name);

        ResponseEntity<ApiResponse<Void>> res = handler.handleApi(ex);

        assertEquals(code, res.getStatusCode().value());
        assertFalse(res.getBody().success());
        assertEquals("lỗi " + name, res.getBody().message());
    }

    @Test
    void apiExceptionFactories_useExpectedStatus() {
        assertEquals(HttpStatus.BAD_REQUEST, ApiException.badRequest("x").getStatus());
        assertEquals(HttpStatus.UNAUTHORIZED, ApiException.unauthorized("x").getStatus());
        assertEquals(HttpStatus.FORBIDDEN, ApiException.forbidden("x").getStatus());
        assertEquals(HttpStatus.NOT_FOUND, ApiException.notFound("x").getStatus());
        assertEquals(HttpStatus.CONFLICT, ApiException.conflict("x").getStatus());
    }

    @Test
    void unexpectedException_returns500WithoutLeakingDetails() {
        ResponseEntity<ApiResponse<Void>> res =
                handler.handleOther(new IllegalStateException("mật khẩu DB = hunter2"));

        assertEquals(500, res.getStatusCode().value());
        assertFalse(res.getBody().message().contains("hunter2"));
        assertTrue(res.getBody().message().contains("Lỗi hệ thống"));
    }
}
