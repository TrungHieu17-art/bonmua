package com.tthu3d.api;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;

/** Ông già Noel qua HTTP thật. Profile test không có API key nên AI chạy chế độ dự phòng (không gọi Claude). */
class CompanionApiTest extends ApiTestBase {

    @Test
    void options_arePublic_andFirstMenuItemIsReadingLetters() throws Exception {
        getAs(null, "/companion/options")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.name").value("Ông già Noel"))
                .andExpect(jsonPath("$.data.menu[0].id").value("read_letters"))
                .andExpect(jsonPath("$.data.moodQuestion").value("Hôm nay bạn thế nào?"))
                .andExpect(jsonPath("$.data.moods.length()").value(5))
                .andExpect(jsonPath("$.data.composerQuestion").value("Bạn muốn thư gửi cho người cần nó để làm gì?"))
                .andExpect(jsonPath("$.data.purposes.length()").value(5))
                .andExpect(jsonPath("$.data.purposes[?(@.key=='COMFORT')].label").value("An ủi"));
    }

    @Test
    void readLetters_byChosenMood_returnsIntroAndMatchingLetters_anonymously() throws Exception {
        String token = registerUser(uniqueName("tacgia"));
        String sad = createSent(token, "Mọi chuyện rồi sẽ ổn thôi", "COMFORT");
        createSent(token, "Chúc mừng bạn nhé", "CELEBRATE");

        var res = postAs(null, "/companion/read-letters", "{\"purpose\":\"COMFORT\"}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.purpose").value("COMFORT"))
                .andExpect(jsonPath("$.data.matched").value(true))
                .andExpect(jsonPath("$.data.intro").isNotEmpty())
                .andExpect(jsonPath("$.data.letters.length()").value(1))
                .andExpect(jsonPath("$.data.letters[0].id").value(sad));
        String body = bodyOf(res).toLowerCase();
        assertFalse(body.contains("author"), "AI không được lộ người gửi");
    }

    @Test
    void readLetters_byFreeText_understandsMoodWithoutAiKey() throws Exception {
        String token = registerUser(uniqueName("tacgia"));
        createSent(token, "Cố lên, bạn làm được", "ENCOURAGE");

        postAs(null, "/companion/read-letters", json("mood", "Áp lực deadline quá, mệt mỏi rồi"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.purpose").value("ENCOURAGE"))
                .andExpect(jsonPath("$.data.matched").value(true));
    }

    @Test
    void readLetters_whenNoLetterMatches_readsOthersAndSaysSo() throws Exception {
        String token = registerUser(uniqueName("tacgia"));
        createSent(token, "Chia vui cùng bạn", "CELEBRATE");

        postAs(null, "/companion/read-letters", "{\"purpose\":\"GRATITUDE\"}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.matched").value(false))
                .andExpect(jsonPath("$.data.letters.length()").value(1));
    }

    @Test
    void readLetters_whenSkyIsEmpty_returnsEmptyListGracefully() throws Exception {
        postAs(null, "/companion/read-letters", "{\"purpose\":\"COMFORT\"}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.letters.length()").value(0))
                .andExpect(jsonPath("$.data.intro").isNotEmpty());
    }

    @Test
    void readLetters_neverRereadsTheViewersOwnLetters() throws Exception {
        String lan = registerUser(uniqueName("lan"));
        String own = createSent(lan, "thư của chính mình", "COMFORT");

        String body = bodyOf(postAs(lan, "/companion/read-letters", "{\"purpose\":\"COMFORT\"}").andExpect(status().isOk()));
        assertFalse(body.contains(own));
    }

    @Test
    void readLetters_atMostThreeLetters() throws Exception {
        String token = registerUser(uniqueName("tacgia"));
        for (int i = 0; i < 8; i++) {
            createSent(token, "an ủi số " + i, "COMFORT");
        }
        postAs(null, "/companion/read-letters", "{\"purpose\":\"COMFORT\"}")
                .andExpect(jsonPath("$.data.letters.length()").value(3));
    }

    @Test
    void readLetters_crisisPhrase_getsSupportMessage() throws Exception {
        postAs(null, "/companion/read-letters", json("mood", "mình không muốn sống nữa"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.purpose").value("COMFORT"))
                .andExpect(jsonPath("$.data.intro").value(org.hamcrest.Matchers.containsString("không phải một mình")));
    }

    @Test
    void readLetters_validation() throws Exception {
        postAs(null, "/companion/read-letters", "{}").andExpect(status().isBadRequest());
        postAs(null, "/companion/read-letters", json("mood", "   ")).andExpect(status().isBadRequest());
        postAs(null, "/companion/read-letters", json("mood", "x".repeat(201))).andExpect(status().isBadRequest());
        postAs(null, "/companion/read-letters", "{\"purpose\":\"KHONG_CO\"}").andExpect(status().isBadRequest());
    }

    @Test
    void readLetters_hiddenLettersAreNeverRead() throws Exception {
        String token = registerUser(uniqueName("tacgia"));
        String id = createSent(token, "thư vi phạm", "COMFORT");
        String mod = userWithRole(uniqueName("mod"), com.tthu3d.model.Role.MODERATOR);
        putAs(mod, "/moderation/letters/" + id + "/hide", json("reason", "spam"));

        String body = bodyOf(postAs(null, "/companion/read-letters", "{\"purpose\":\"COMFORT\"}"));
        assertFalse(body.contains(id));
        assertTrue(body.contains("\"letters\":[]"));
    }
}
