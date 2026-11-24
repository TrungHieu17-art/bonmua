package com.tthu3d.api;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.tthu3d.model.Role;
import org.junit.jupiter.api.Test;

class AdminApiTest extends ApiTestBase {

    @Test
    void nonAdmins_areForbidden_andAnonymousIsUnauthorized() throws Exception {
        String user = registerUser(uniqueName("lan"));
        String mod = userWithRole(uniqueName("mod"), Role.MODERATOR);
        for (String token : new String[] {user, mod}) {
            getAs(token, "/admin/users").andExpect(status().isForbidden());
            getAs(token, "/admin/letters").andExpect(status().isForbidden());
            putAs(token, "/admin/users/x/role", json("role", "ADMIN")).andExpect(status().isForbidden());
        }
        getAs(null, "/admin/users").andExpect(status().isUnauthorized());
    }

    @Test
    void admin_seesEveryLetterInEveryStatus_withAuthorUsername() throws Exception {
        String author = uniqueName("tacgia");
        String lan = registerUser(author);
        createDraft(lan, "nháp");
        String sent = createSent(lan, "đã gửi");
        String mod = userWithRole(uniqueName("mod"), Role.MODERATOR);
        putAs(mod, "/moderation/letters/" + sent + "/hide", json("reason", "spam"));

        getAs(adminToken(), "/admin/letters")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.length()").value(2))
                .andExpect(jsonPath("$.data[*].authorUsername").value(org.hamcrest.Matchers.everyItem(org.hamcrest.Matchers.is(author))))
                .andExpect(jsonPath("$.data[*].status").value(org.hamcrest.Matchers.containsInAnyOrder("DRAFT", "HIDDEN")));
    }

    @Test
    void admin_listsUsers_withoutPasswordHashes() throws Exception {
        registerUser(uniqueName("lan"));
        var res = getAs(adminToken(), "/admin/users").andExpect(status().isOk());
        String body = bodyOf(res);
        org.junit.jupiter.api.Assertions.assertTrue(body.contains(ADMIN_USER));
        org.junit.jupiter.api.Assertions.assertFalse(body.toLowerCase().contains("password"));
        org.junit.jupiter.api.Assertions.assertFalse(body.contains("$2"));
    }

    @Test
    void admin_canPromoteUserToModerator_whichTakesEffectAfterRelogin() throws Exception {
        String name = uniqueName("minh");
        String oldToken = registerUser(name);
        String id = users.findByUsernameIgnoreCase(name).orElseThrow().getId();

        putAs(adminToken(), "/admin/users/" + id + "/role", json("role", "MODERATOR"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.role").value("MODERATOR"));
        assertEquals(Role.MODERATOR, users.findById(id).orElseThrow().getRole());

        getAs(oldToken, "/moderation/letters").andExpect(status().isForbidden()); // token cũ vẫn mang role USER
        getAs(login(name, "matkhau1"), "/moderation/letters").andExpect(status().isOk());
    }

    @Test
    void admin_cannotChangeOwnRole() throws Exception {
        String adminId = users.findByUsernameIgnoreCase(ADMIN_USER).orElseThrow().getId();
        putAs(adminToken(), "/admin/users/" + adminId + "/role", json("role", "USER")).andExpect(status().isBadRequest());
        assertEquals(Role.ADMIN, users.findById(adminId).orElseThrow().getRole());
    }

    @Test
    void setRole_rejectsUnknownRoleAndMissingRole_andUnknownUser() throws Exception {
        String name = uniqueName("lan");
        registerUser(name);
        String id = users.findByUsernameIgnoreCase(name).orElseThrow().getId();
        String admin = adminToken();
        putAs(admin, "/admin/users/" + id + "/role", json("role", "SUPERUSER")).andExpect(status().isBadRequest());
        putAs(admin, "/admin/users/" + id + "/role", "{}").andExpect(status().isBadRequest());
        putAs(admin, "/admin/users/khong-co/role", json("role", "USER")).andExpect(status().isNotFound());
    }
}
