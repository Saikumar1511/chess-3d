package com.chess3d.backend.config;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.config.annotation.CorsRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

@Configuration
public class ApiCorsConfig implements WebMvcConfigurer {
    private final String[] origins;

    public ApiCorsConfig(@Value("${CHESS_ALLOWED_ORIGINS:}") String[] origins) {
        this.origins = origins;
    }

    @Override
    public void addCorsMappings(CorsRegistry registry) {
        if (origins.length > 0) {
            registry.addMapping("/api/**")
                    .allowedOrigins(origins).allowCredentials(true)
                    .allowedMethods("GET", "POST")
                    .allowedHeaders("Authorization", "Content-Type", "X-Match-Key", "X-Chess-Client");
        }
    }
}
