package com.tthu3d.api;

import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;

import com.jayway.jsonpath.JsonPath;
import com.tthu3d.model.Role;
import com.tthu3d.repository.LetterRepository;
import com.tthu3d.repository.UserRepository;
import java.nio.charset.StandardCharsets;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;

/**
 * Nền chung cho test API: khởi động toàn bộ ứng dụng (profile "test" → H2 trong bộ nhớ, xem
 * src/test/resources/application-test.properties) và gọi endpoint qua MockMvc + CHUỖI FILTER BẢO MẬT THẬT,
 * nên test phân quyền/JWT chạy đúng như production. Mỗi test bắt đầu với CSDL sạch (chỉ còn tài khoản admin).
 *
 * MockMvc gọi thẳng vào servlet nên đường dẫn KHÔNG có tiền tố context-path "/api/v1".
 */
@SpringBootTest
@ActiveProfiles("test")
abstract class ApiTestBase {

    protected static final String ADMIN_USER = "admin-test";
    protected static final String ADMIN_PASS = "test-admin-pass";

    @Autowired
    private WebApplicationContext context;
    @Autowired
    protected LetterRepository letters;
    @Autowired
    protected UserRepository users;

    protected MockMvc mvc;

    @BeforeEach
    void setUpBase() {
        mvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
        letters.deleteAll();
        users.findAll().stream().filter(u -> u.getRole() != Role.ADMIN).forEach(users::delete);
    }

    // ── tạo JSON an toàn (escape " và \ và xuống dòng) ───────────────────
    protected static String json(String... keyValues) {
        StringBuilder sb = new StringBuilder("{");
        for (int i = 0; i < keyValues.length; i += 2) {
            if (i > 0) {
                sb.append(',');
            }
            sb.append('"').append(keyValues[i]).append("\":\"")
                    .append(keyValues[i + 1].replace("\\", "\\\\").replace("\"", "\\\"").replace("\n", "\\n"))
                    .append('"');
        }
        return sb.append('}').toString();
    }

    /** Body hợp lệ để tạo/sửa thư (mục đích mặc định COMFORT). */
    protected static String letterJson(String content) {
        return letterJson(content, "COMFORT");
    }

    protected static String letterJson(String content, String purpose) {
        return json("content", content, "purpose", purpose);
    }

    protected static String uniqueName(String prefix) {
        return prefix + "_" + UUID.randomUUID().toString().substring(0, 8);
    }

    // ── gọi request ───────────────────────────────────────────────────
    protected ResultActions send(MockHttpServletRequestBuilder request, String token, String body) throws Exception {
        if (token != null) {
            request.header("Authorization", "Bearer " + token);
        }
        if (body != null) {
            request.contentType(MediaType.APPLICATION_JSON).characterEncoding("UTF-8").content(body.getBytes(StandardCharsets.UTF_8));
        }
        return mvc.perform(request);
    }

    protected ResultActions getAs(String token, String url) throws Exception {
        return send(get(url), token, null);
    }

    protected ResultActions postAs(String token, String url, String body) throws Exception {
        return send(post(url), token, body);
    }

    protected ResultActions putAs(String token, String url, String body) throws Exception {
        return send(put(url), token, body);
    }

    protected ResultActions deleteAs(String token, String url) throws Exception {
        return send(delete(url), token, null);
    }

    protected static String read(ResultActions result, String jsonPath) throws Exception {
        MvcResult r = result.andReturn();
        Object value = JsonPath.read(r.getResponse().getContentAsString(StandardCharsets.UTF_8), jsonPath);
        return value == null ? null : value.toString();
    }

    protected static String bodyOf(ResultActions result) throws Exception {
        return result.andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
    }

    // ── thao tác thường dùng ──────────────────────────────────────────
    /** Đăng ký tài khoản mới, trả về JWT. */
    protected String registerUser(String username) throws Exception {
        return read(postAs(null, "/auth/register", json("username", username, "password", "matkhau1")), "$.data.token");
    }

    protected String login(String username, String password) throws Exception {
        return read(postAs(null, "/auth/login", json("username", username, "password", password)), "$.data.token");
    }

    protected String adminToken() throws Exception {
        return login(ADMIN_USER, ADMIN_PASS);
    }

    /** Tạo thư nháp, trả về id. */
    protected String createDraft(String token, String content) throws Exception {
        return createDraft(token, content, "COMFORT");
    }

    protected String createDraft(String token, String content, String purpose) throws Exception {
        return read(postAs(token, "/letters", letterJson(content, purpose)), "$.data.id");
    }

    /** Tạo và gửi thư lên không trung, trả về id. */
    protected String createSent(String token, String content) throws Exception {
        return createSent(token, content, "COMFORT");
    }

    protected String createSent(String token, String content, String purpose) throws Exception {
        String id = createDraft(token, content, purpose);
        postAs(token, "/letters/" + id + "/send", null);
        return id;
    }

    /** Tạo người dùng rồi nâng lên role chỉ định (đăng nhập lại để token mang role mới). */
    protected String userWithRole(String username, Role role) throws Exception {
        registerUser(username);
        String userId = users.findByUsernameIgnoreCase(username).orElseThrow().getId();
        putAs(adminToken(), "/admin/users/" + userId + "/role", json("role", role.name()));
        return login(username, "matkhau1");
    }
}
