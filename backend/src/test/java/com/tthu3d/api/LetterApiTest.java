package com.tthu3d.api;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;

class LetterApiTest extends ApiTestBase {

    // ── bắt buộc đăng nhập để viết ────────────────────────────────────────
    @Test
    void anonymous_cannotCreateListEditSendOrDelete() throws Exception {
        postAs(null, "/letters", letterJson("hi")).andExpect(status().isUnauthorized());
        getAs(null, "/letters/mine").andExpect(status().isUnauthorized());
        putAs(null, "/letters/x", letterJson("hi")).andExpect(status().isUnauthorized());
        postAs(null, "/letters/x/send", null).andExpect(status().isUnauthorized());
        deleteAs(null, "/letters/x").andExpect(status().isUnauthorized());
    }

    // ── tạo / liệt kê ────────────────────────────────────────────────────
    @Test
    void create_makesDraftOwnedByCaller_andKeepsVietnameseText() throws Exception {
        String token = registerUser(uniqueName("lan"));
        postAs(token, "/letters", letterJson("  Gửi trăng rằm một lời chúc  "))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.status").value("DRAFT"))
                .andExpect(jsonPath("$.data.content").value("Gửi trăng rằm một lời chúc"));
    }

    @Test
    void create_rejectsBlankAndTooLongContent() throws Exception {
        String token = registerUser(uniqueName("lan"));
        postAs(token, "/letters", letterJson("   ")).andExpect(status().isBadRequest());
        postAs(token, "/letters", letterJson("x".repeat(501))).andExpect(status().isBadRequest());
        postAs(token, "/letters", letterJson("x".repeat(500))).andExpect(status().isCreated());
    }

    @Test
    void mine_listsOnlyOwnLetters_newestFirst() throws Exception {
        String lan = registerUser(uniqueName("lan"));
        String minh = registerUser(uniqueName("minh"));
        createDraft(lan, "thư 1 của lan");
        Thread.sleep(5); // đảm bảo createdAt khác nhau
        createDraft(lan, "thư 2 của lan");
        createDraft(minh, "thư của minh");

        getAs(lan, "/letters/mine")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.length()").value(2))
                .andExpect(jsonPath("$.data[0].content").value("thư 2 của lan"))
                .andExpect(jsonPath("$.data[1].content").value("thư 1 của lan"));
    }

    // ── sửa / xóa / gửi: chỉ chủ thư ────────────────────────────────────
    @Test
    void owner_canEditDraftAndSentLetter() throws Exception {
        String token = registerUser(uniqueName("lan"));
        String draft = createDraft(token, "nháp");
        putAs(token, "/letters/" + draft, letterJson("nháp đã sửa"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.content").value("nháp đã sửa"));

        String sent = createSent(token, "đã gửi");
        putAs(token, "/letters/" + sent, letterJson("đã gửi, sửa lại"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("SENT"))
                .andExpect(jsonPath("$.data.content").value("đã gửi, sửa lại"));
    }

    @Test
    void otherUser_cannotEditSendOrDeleteSomeoneElsesLetter() throws Exception {
        String lan = registerUser(uniqueName("lan"));
        String minh = registerUser(uniqueName("minh"));
        String id = createDraft(lan, "của lan");

        putAs(minh, "/letters/" + id, letterJson("hack")).andExpect(status().isForbidden());
        postAs(minh, "/letters/" + id + "/send", null).andExpect(status().isForbidden());
        deleteAs(minh, "/letters/" + id).andExpect(status().isForbidden());

        getAs(lan, "/letters/mine").andExpect(jsonPath("$.data[0].content").value("của lan"));
    }

    @Test
    void owner_canDelete_thenLetterIsGone() throws Exception {
        String token = registerUser(uniqueName("lan"));
        String id = createDraft(token, "sẽ xóa");
        deleteAs(token, "/letters/" + id).andExpect(status().isOk());
        getAs(token, "/letters/mine").andExpect(jsonPath("$.data.length()").value(0));
        postAs(token, "/letters/" + id + "/send", null).andExpect(status().isNotFound());
    }

    @Test
    void operations_onUnknownLetter_areNotFound() throws Exception {
        String token = registerUser(uniqueName("lan"));
        putAs(token, "/letters/khong-co", letterJson("x")).andExpect(status().isNotFound());
        deleteAs(token, "/letters/khong-co").andExpect(status().isNotFound());
    }

    // ── gửi ──────────────────────────────────────────────────────────────
    @Test
    void send_movesDraftToSent_andCannotBeSentTwice() throws Exception {
        String token = registerUser(uniqueName("lan"));
        String id = createDraft(token, "sắp bay");

        postAs(token, "/letters/" + id + "/send", null)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("SENT"))
                .andExpect(jsonPath("$.data.sentAt").isNotEmpty());
        postAs(token, "/letters/" + id + "/send", null).andExpect(status().isBadRequest());
    }

    // ── "không trung": ẩn danh, ngẫu nhiên, công khai ────────────────────
    @Test
    void sky_isPublic_andDraftLettersNeverAppear() throws Exception {
        String token = registerUser(uniqueName("lan"));
        createDraft(token, "chỉ là nháp");
        getAs(null, "/letters/sky").andExpect(status().isOk()).andExpect(jsonPath("$.data.length()").value(0));
    }

    @Test
    void sky_anonymousViewer_seesSentLetter_withoutAnyAuthorInfo() throws Exception {
        String lan = uniqueName("tacgia");
        String token = registerUser(lan);
        String id = createSent(token, "thư ẩn danh");

        var res = getAs(null, "/letters/sky").andExpect(status().isOk()).andExpect(jsonPath("$.data[0].id").value(id));
        String body = bodyOf(res).toLowerCase();
        assertFalse(body.contains("author"), "response không được chứa trường author*");
        assertFalse(body.contains(lan.toLowerCase()), "response không được lộ tên người gửi");
        assertFalse(body.contains("status"), "response công khai không cần lộ trạng thái");
    }

    @Test
    void sky_forLoggedInViewer_excludesTheirOwnLetters() throws Exception {
        String lan = registerUser(uniqueName("lan"));
        String minh = registerUser(uniqueName("minh"));
        String lanLetter = createSent(lan, "của lan");
        String minhLetter = createSent(minh, "của minh");

        String forLan = bodyOf(getAs(lan, "/letters/sky"));
        assertTrue(forLan.contains(minhLetter));
        assertFalse(forLan.contains(lanLetter));

        String forMinh = bodyOf(getAs(minh, "/letters/sky"));
        assertTrue(forMinh.contains(lanLetter));
        assertFalse(forMinh.contains(minhLetter));
    }

    @Test
    void sky_withInvalidToken_stillWorksAsAnonymous() throws Exception {
        String token = registerUser(uniqueName("lan"));
        String id = createSent(token, "vẫn đọc được");
        getAs("token.hong.roi", "/letters/sky").andExpect(status().isOk()).andExpect(jsonPath("$.data[0].id").value(id));
    }

    @Test
    void sky_honoursSizeParameter_andCapsIt() throws Exception {
        String token = registerUser(uniqueName("lan"));
        for (int i = 0; i < 25; i++) {
            createSent(token, "thư số " + i);
        }
        getAs(null, "/letters/sky?size=3").andExpect(jsonPath("$.data.length()").value(3));
        getAs(null, "/letters/sky").andExpect(jsonPath("$.data.length()").value(6)); // mặc định
        getAs(null, "/letters/sky?size=1000").andExpect(jsonPath("$.data.length()").value(20)); // trần
        getAs(null, "/letters/sky?size=0").andExpect(jsonPath("$.data.length()").value(1)); // sàn
    }

    @Test
    void sky_returnsDifferentLettersOverManyDraws() throws Exception {
        String token = registerUser(uniqueName("lan"));
        for (int i = 0; i < 12; i++) {
            createSent(token, "thư " + i);
        }
        var seen = new java.util.HashSet<String>();
        for (int i = 0; i < 15; i++) {
            seen.add(read(getAs(null, "/letters/sky?size=1"), "$.data[0].id"));
        }
        assertTrue(seen.size() > 1, "ngẫu nhiên: 15 lần rút từ 12 thư phải ra nhiều hơn 1 thư khác nhau");
    }

    // ── mục đích thư ("bạn muốn thư giúp người nhận điều gì?") ─────────────
    @Test
    void create_requiresPurpose_andRejectsUnknownPurpose() throws Exception {
        String token = registerUser(uniqueName("lan"));
        postAs(token, "/letters", json("content", "thiếu mục đích"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("Hãy chọn mục đích của thư."));
        postAs(token, "/letters", letterJson("sai mục đích", "KHONG_CO")).andExpect(status().isBadRequest());
    }

    @Test
    void create_storesPurpose_andEditCanChangeIt() throws Exception {
        String token = registerUser(uniqueName("lan"));
        String id = read(postAs(token, "/letters", letterJson("chúc mừng nhé", "CELEBRATE"))
                .andExpect(status().isCreated()).andExpect(jsonPath("$.data.purpose").value("CELEBRATE")), "$.data.id");

        putAs(token, "/letters/" + id, letterJson("cảm ơn nhiều", "GRATITUDE"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.purpose").value("GRATITUDE"));
        getAs(token, "/letters/mine").andExpect(jsonPath("$.data[0].purpose").value("GRATITUDE"));
    }

    @Test
    void sky_canBeFilteredByPurpose_andRejectsUnknownPurpose() throws Exception {
        String token = registerUser(uniqueName("lan"));
        String comfort = createSent(token, "an ủi", "COMFORT");
        createSent(token, "chia vui", "CELEBRATE");

        getAs(null, "/letters/sky?purpose=COMFORT")
                .andExpect(jsonPath("$.data.length()").value(1))
                .andExpect(jsonPath("$.data[0].id").value(comfort))
                .andExpect(jsonPath("$.data[0].purpose").value("COMFORT"));
        getAs(null, "/letters/sky").andExpect(jsonPath("$.data.length()").value(2));
        getAs(null, "/letters/sky?purpose=KHONG_CO").andExpect(status().isBadRequest());
    }

    @Test
    void deletedLetter_disappearsFromSky() throws Exception {
        String token = registerUser(uniqueName("lan"));
        String id = createSent(token, "sắp biến mất");
        deleteAs(token, "/letters/" + id).andExpect(status().isOk());
        getAs(null, "/letters/sky").andExpect(jsonPath("$.data.length()").value(0));
    }
}
