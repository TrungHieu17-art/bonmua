package com.tthu3d.service;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.sun.net.httpserver.HttpServer;
import com.tthu3d.exception.ApiException;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;

/** Unit test: không gọi Azure thật — dùng HttpServer cục bộ giả làm endpoint. */
class SpeechServiceTest {

    private static SpeechService service(String key, String endpoint) {
        return new SpeechService(key, "southeastasia", endpoint, "vi-VN-HoaiMyNeural", "-8%", "0%", 5, 60);
    }

    @Test
    void withoutKey_isDisabled_andSynthesizeIs503() {
        SpeechService s = service("", "");
        assertFalse(s.enabled());
        ApiException e = assertThrows(ApiException.class, () -> s.synthesize("xin chào"));
        assertEquals(HttpStatus.SERVICE_UNAVAILABLE, e.getStatus());
    }

    @Test
    void ssml_escapesUserText_soTagsCannotBeInjected() {
        String ssml = service("k", "").buildSsml("a <break time='9s'/> & b");
        assertTrue(ssml.contains("a &lt;break time=&apos;9s&apos;/&gt; &amp; b"));
        assertFalse(ssml.contains("<break"));
        assertTrue(ssml.contains("name='vi-VN-HoaiMyNeural'"));
        assertTrue(ssml.contains("rate='-8%'"));
    }

    @Test
    void synthesize_sendsKeyAndSsml_andReturnsAudioBytes() throws Exception {
        AtomicReference<String> keyHeader = new AtomicReference<>();
        AtomicReference<String> body = new AtomicReference<>();
        byte[] audio = {1, 2, 3, 4};
        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/", ex -> {
            keyHeader.set(ex.getRequestHeaders().getFirst("Ocp-Apim-Subscription-Key"));
            body.set(new String(ex.getRequestBody().readAllBytes(), StandardCharsets.UTF_8));
            ex.sendResponseHeaders(200, audio.length);
            ex.getResponseBody().write(audio);
            ex.close();
        });
        server.start();
        try {
            SpeechService s = service("secret-key", "http://127.0.0.1:" + server.getAddress().getPort() + "/v1");
            assertArrayEquals(audio, s.synthesize("Cố lên nhé"));
            assertEquals("secret-key", keyHeader.get());
            assertTrue(body.get().contains("Cố lên nhé"));
        } finally {
            server.stop(0);
        }
    }

    @Test
    void azureError_becomes502() throws Exception {
        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/", ex -> {
            ex.sendResponseHeaders(401, -1);
            ex.close();
        });
        server.start();
        try {
            SpeechService s = service("bad", "http://127.0.0.1:" + server.getAddress().getPort() + "/v1");
            ApiException e = assertThrows(ApiException.class, () -> s.synthesize("x"));
            assertEquals(HttpStatus.BAD_GATEWAY, e.getStatus());
        } finally {
            server.stop(0);
        }
    }
}
