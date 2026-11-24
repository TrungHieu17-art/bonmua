package com.tthu3d.api;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.tthu3d.model.Role;
import org.junit.jupiter.api.Test;

class ModerationApiTest extends ApiTestBase {

    @Test
    void regularUser_cannotUseModerationEndpoints() throws Exception {
        String user = registerUser(uniqueName("lan"));
        getAs(user, "/moderation/letters").andExpect(status().isForbidden());
        putAs(user, "/moderation/letters/x/hide", json("reason", "spam")).andExpect(status().isForbidden());
        putAs(user, "/moderation/letters/x/restore", null).andExpect(status().isForbidden());
    }

    @Test
    void anonymous_isUnauthorized() throws Exception {
        getAs(null, "/moderation/letters").andExpect(status().isUnauthorized());
    }

    @Test
    void moderator_listsSentAndHiddenLetters_butNeverDrafts_andNeverAuthors() throws Exception {
        String author = uniqueName("tacgia");
        String lan = registerUser(author);
        createDraft(lan, "nháp bí mật");
        String sent = createSent(lan, "thư công khai");
        String mod = userWithRole(uniqueName("mod"), Role.MODERATOR);

        var res = getAs(mod, "/moderation/letters")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.length()").value(1))
                .andExpect(jsonPath("$.data[0].id").value(sent));
        String body = bodyOf(res).toLowerCase();
        assertFalse(body.contains(author.toLowerCase()), "người kiểm duyệt không được thấy người gửi");
        assertFalse(body.contains("author"));
    }

    @Test
    void hide_requiresReason() throws Exception {
        String lan = registerUser(uniqueName("lan"));
        String id = createSent(lan, "x");
        String mod = userWithRole(uniqueName("mod"), Role.MODERATOR);
        putAs(mod, "/moderation/letters/" + id + "/hide", json("reason", "")).andExpect(status().isBadRequest());
        putAs(mod, "/moderation/letters/" + id + "/hide", "{}").andExpect(status().isBadRequest());
    }

    @Test
    void hide_removesLetterFromSky_ownerSeesReason_andCannotEdit_thenRestoreBringsItBack() throws Exception {
        String lan = registerUser(uniqueName("lan"));
        String id = createSent(lan, "thư vi phạm");
        String mod = userWithRole(uniqueName("mod"), Role.MODERATOR);

        putAs(mod, "/moderation/letters/" + id + "/hide", json("reason", "spam quảng cáo"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("HIDDEN"))
                .andExpect(jsonPath("$.data.moderationNote").value("spam quảng cáo"));

        getAs(null, "/letters/sky").andExpect(jsonPath("$.data.length()").value(0));
        getAs(lan, "/letters/mine")
                .andExpect(jsonPath("$.data[0].status").value("HIDDEN"))
                .andExpect(jsonPath("$.data[0].moderationNote").value("spam quảng cáo"));
        putAs(lan, "/letters/" + id, letterJson("sửa để lách")).andExpect(status().isBadRequest());
        putAs(mod, "/moderation/letters/" + id + "/hide", json("reason", "lần hai")).andExpect(status().isBadRequest());

        putAs(mod, "/moderation/letters/" + id + "/restore", null)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("SENT"))
                .andExpect(jsonPath("$.data.moderationNote").doesNotExist());
        assertTrue(bodyOf(getAs(null, "/letters/sky")).contains(id));
    }

    @Test
    void owner_canStillDeleteAHiddenLetter() throws Exception {
        String lan = registerUser(uniqueName("lan"));
        String id = createSent(lan, "bị ẩn rồi xóa");
        String mod = userWithRole(uniqueName("mod"), Role.MODERATOR);
        putAs(mod, "/moderation/letters/" + id + "/hide", json("reason", "spam"));
        deleteAs(lan, "/letters/" + id).andExpect(status().isOk());
    }

    @Test
    void restore_onlyWorksOnHiddenLetters() throws Exception {
        String lan = registerUser(uniqueName("lan"));
        String id = createSent(lan, "đang hiển thị");
        String mod = userWithRole(uniqueName("mod"), Role.MODERATOR);
        putAs(mod, "/moderation/letters/" + id + "/restore", null).andExpect(status().isBadRequest());
    }

    @Test
    void hide_unknownLetter_isNotFound() throws Exception {
        String mod = userWithRole(uniqueName("mod"), Role.MODERATOR);
        putAs(mod, "/moderation/letters/khong-co/hide", json("reason", "spam")).andExpect(status().isNotFound());
    }

    @Test
    void admin_canModerateToo() throws Exception {
        String lan = registerUser(uniqueName("lan"));
        String id = createSent(lan, "admin ẩn");
        putAs(adminToken(), "/moderation/letters/" + id + "/hide", json("reason", "vi phạm"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.status").value("HIDDEN"));
    }
}
