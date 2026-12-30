package com.chess3d.backend.config;

import jakarta.servlet.*;
import jakarta.servlet.http.*;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;
import java.io.IOException;

@Component
public class SessionFilter extends OncePerRequestFilter {
    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response,
            FilterChain chain) throws ServletException, IOException {
        if (request.getRequestURI().startsWith("/api/")) {
            response.setHeader("Cache-Control", "no-store");
        }
        // A cross-site form cannot set this header. CORS allows only configured UI origins.
        if ("POST".equals(request.getMethod()) && (request.getSession(false) != null ||
                request.getRequestURI().startsWith("/api/account")) &&
                !"1".equals(request.getHeader("X-Chess-Client"))) {
            response.sendError(403);
            return;
        }
        chain.doFilter(request, response);
    }
}
