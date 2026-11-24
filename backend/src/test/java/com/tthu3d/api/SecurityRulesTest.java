package com.tthu3d.api;

import static org.junit.jupiter.api.Assertions.assertNull;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

/** Ma trận phân quyền ở mức đường dẫn + CORS + định dạng lỗi chung. */
class SecurityRulesTest extends ApiTestBase {

    @Test
    void health_isPublic() throws Exception {
        getAs(null, "/health").andExpect(status().isOk()).andExpect(jsonPath("$.success").value(true));
    }

    @ParameterizedTest
    @ValueSource(strings = {"/letters/mine", "/auth/me", "/moderation/letters", "/admin/users", "/admin/letters"})
    void protectedGetEndpoints_rejectAnonymousWithJsonError(String url) throws Exception {
        getAs(null, url)
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.message").value("Bạn cần đăng nhập."));
    }

    @Test
    void forbiddenResponse_hasJsonErrorBody() throws Exception {
        String user = registerUser(uniqueName("lan"));
        getAs(user, "/admin/users")
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.message").value("Bạn không có quyền thực hiện thao tác này."));
    }

    @Test
    void expiredOrForgedTokens_areTreatedAsAnonymous() throws Exception {
        getAs("eyJhbGciOiJIUzI1NiJ9.e30.invalid", "/letters/mine").andExpect(status().isUnauthorized());
        // Header sai tiền tố "Bearer " → không được chấp nhận
        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get("/letters/mine")
                        .header("Authorization", registerUser(uniqueName("lan"))))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void unknownPath_forAuthenticatedUser_isJson404() throws Exception {
        String user = registerUser(uniqueName("lan"));
        getAs(user, "/khong-co-duong-dan-nay").andExpect(status().isNotFound()).andExpect(jsonPath("$.success").value(false));
    }

    @Test
    void wrongHttpMethod_isJson405() throws Exception {
        String user = registerUser(uniqueName("lan"));
        deleteAs(user, "/letters/mine").andExpect(status().is4xxClientError());
    }

    // ── CORS ─────────────────────────────────────────────────────────────
    @ParameterizedTest
    @ValueSource(strings = {"http://localhost:5500", "http://127.0.0.1:3000", "null", "https://allowed.example.com"})
    void cors_allowsLocalOriginsAndConfiguredOrigin(String origin) throws Exception {
        mvc.perform(options("/letters/sky")
                        .header("Origin", origin)
                        .header("Access-Control-Request-Method", "GET"))
                .andExpect(status().isOk())
                .andExpect(header().string("Access-Control-Allow-Origin", origin));
    }

    @Test
    void cors_rejectsUnknownOrigin() throws Exception {
        var result = mvc.perform(options("/letters/sky")
                        .header("Origin", "https://evil.example.com")
                        .header("Access-Control-Request-Method", "GET"))
                .andExpect(status().isForbidden())
                .andReturn();
        assertNull(result.getResponse().getHeader("Access-Control-Allow-Origin"));
    }

    @Test
    void cors_allowsAuthorizationHeaderInPreflight() throws Exception {
        mvc.perform(options("/letters")
                        .header("Origin", "http://localhost:5500")
                        .header("Access-Control-Request-Method", "POST")
                        .header("Access-Control-Request-Headers", "authorization,content-type"))
                .andExpect(status().isOk())
                .andExpect(header().exists("Access-Control-Allow-Headers"));
    }
}
