package com.example.testserver;

import java.util.Map;
import java.util.UUID;
import com.google.gson.Gson;
import org.apache.commons.lang3.StringUtils;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@SpringBootApplication
@RestController
public class Application {
    private final Gson gson = new Gson();

    public static void main(String[] args) {
        SpringApplication app = new SpringApplication(Application.class);
        app.setDefaultProperties(Map.of("server.address", "127.0.0.1", "server.port", "8082"));
        app.run(args);
    }

    @GetMapping(value = "/", produces = "application/json")
    public String index() {
        return gson.toJson(Map.of(
            "application", "java-server",
            "version", "1.0.0",
            "requestId", UUID.randomUUID().toString(),
            "message", StringUtils.capitalize("hello from Java")
        ));
    }

    @GetMapping("/health")
    public Map<String, String> health() {
        return Map.of("status", "healthy");
    }
}
