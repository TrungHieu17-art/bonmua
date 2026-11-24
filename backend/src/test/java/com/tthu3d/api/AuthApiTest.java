package com.tthu3d.api;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.tthu3d.model.Role;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

class AuthApiTest extends ApiTestBase {

    @Test
    void register_createsUserRole_andReturnsUsableToken() throws Exception {
        String name = uniqueName("lan");
        var res = postAs(null, "/auth/register", json("username", name, "password", "matkhau1"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.username").value(name))
                .andExpect(jsonPath("$.data.role").value("USER"));
        String token = read(res, "$.data.token");

        getAs(token, "/auth/me").andExpect(status().isOk()).andExpect(jsonPath("$.data.username").value(name));
    }

    @Test
    void register_storesPasswordHashedNeverPlain() throws Exception {
        String name = uniqueName("hash");
        registerUser(name);
        String stored = users.findByUsernameIgnoreCase(name).orElseThrow().getPasswordHash();
        assertNotEquals("matkhau1", stored);
        assertEquals(true, stored.startsWith("$2")); // BCrypt
    }

    @Test
    void register_cannotChooseOwnRole() throws Exception {
        String name = uniqueName("sneaky");
        postAs(null, "/auth/register", "{\"username\":\"" + name + "\",\"password\":\"matkhau1\",\"role\":\"ADMIN\"}")
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.role").value("USER"));
        assertEquals(Role.USER, users.findByUsernameIgnoreCase(name).orElseThrow().getRole());
    }

    @Test
    void register_duplicateUsername_ignoringCase_isConflict() throws Exception {
        String name = uniqueName("dup");
        registerUser(name);
        postAs(null, "/auth/register", json("username", name.toUpperCase(), "password", "matkhau1"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.success").value(false));
    }

    @ParameterizedTest
    @CsvSource(delimiter = '|', value = {
            "ab|matkhau1|Tên đăng nhập dài 3–30 ký tự.",
            "ten co dau cach|matkhau1|Tên đăng nhập chỉ gồm chữ, số và dấu gạch dưới.",
            "hople|123|Mật khẩu dài 6–72 ký tự."})
    void register_invalidInput_isBadRequestWithMessage(String username, String password, String expected) throws Exception {
        postAs(null, "/auth/register", json("username", username, "password", password))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value(expected));
    }

    @Test
    void register_malformedJson_isBadRequest() throws Exception {
        postAs(null, "/auth/register", "{not json").andExpect(status().isBadRequest());
    }

    @Test
    void login_withCorrectCredentials_returnsToken() throws Exception {
        String name = uniqueName("login");
        registerUser(name);
        postAs(null, "/auth/login", json("username", name, "password", "matkhau1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.token").isNotEmpty());
    }

    @Test
    void login_isCaseInsensitiveOnUsername() throws Exception {
        String name = uniqueName("Case");
        registerUser(name);
        postAs(null, "/auth/login", json("username", name.toLowerCase(), "password", "matkhau1")).andExpect(status().isOk());
    }

    @Test
    void login_wrongPasswordAndUnknownUser_areIndistinguishable() throws Exception {
        String name = uniqueName("who");
        registerUser(name);
        String wrong = bodyOf(postAs(null, "/auth/login", json("username", name, "password", "saimk123")).andExpect(status().isUnauthorized()));
        String unknown = bodyOf(postAs(null, "/auth/login", json("username", "khongtontai", "password", "saimk123")).andExpect(status().isUnauthorized()));
        assertEquals(
                com.jayway.jsonpath.JsonPath.read(wrong, "$.message").toString(),
                com.jayway.jsonpath.JsonPath.read(unknown, "$.message").toString());
    }

    @Test
    void login_blankFields_isBadRequest() throws Exception {
        postAs(null, "/auth/login", json("username", "", "password", "")).andExpect(status().isBadRequest());
    }

    @Test
    void me_withoutToken_orWithGarbageToken_isUnauthorized() throws Exception {
        getAs(null, "/auth/me").andExpect(status().isUnauthorized()).andExpect(jsonPath("$.success").value(false));
        getAs("garbage.token.value", "/auth/me").andExpect(status().isUnauthorized());
    }

    @Test
    void seededAdmin_canLogin_withAdminRole() throws Exception {
        postAs(null, "/auth/login", json("username", ADMIN_USER, "password", ADMIN_PASS))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.role").value("ADMIN"));
    }
}
