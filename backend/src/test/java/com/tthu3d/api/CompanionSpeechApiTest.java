package com.tthu3d.api;

import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;

/** /companion/speak qua HTTP thật. Profile test không có key Azure → 503 (frontend sẽ dùng giọng trình duyệt). */
class CompanionSpeechApiTest extends ApiTestBase {

    @Test
    void speak_isPublic_andWithoutAzureKeyIs503() throws Exception {
        postAs(null, "/companion/speak", json("text", "Xin chào"))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.success").value(false));
    }

    @Test
    void speak_rejectsBlankAndTooLongText() throws Exception {
        postAs(null, "/companion/speak", json("text", "  ")).andExpect(status().isBadRequest());
        postAs(null, "/companion/speak", json("text", "a".repeat(601))).andExpect(status().isBadRequest());
    }
}
