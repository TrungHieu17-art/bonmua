package com.tthu3d.api;

import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.test.context.TestPropertySource;

/**
 * Giới hạn tần suất của /companion/read-letters. Dùng giới hạn thấp (3) nên cần context riêng — và CSDL H2 riêng
 * để không đụng context chính đang được cache.
 */
@TestPropertySource(properties = {
        "app.companion.rate-limit-max=3",
        "spring.datasource.url=jdbc:h2:mem:tthu3d-ratelimit-test;DB_CLOSE_DELAY=-1"})
class CompanionRateLimitApiTest extends ApiTestBase {

    @Test
    void afterTheLimit_isTooManyRequests_withFriendlyMessage_andOptionsAreNotLimited() throws Exception {
        for (int i = 0; i < 3; i++) {
            postAs(null, "/companion/read-letters", "{\"purpose\":\"COMFORT\"}").andExpect(status().isOk());
        }
        postAs(null, "/companion/read-letters", "{\"purpose\":\"COMFORT\"}")
                .andExpect(status().isTooManyRequests())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.message").value(org.hamcrest.Matchers.containsString("Ông già Noel cần nghỉ")));

        getAs(null, "/companion/options").andExpect(status().isOk());
    }
}
