package com.chess3d.backend.service;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.web.context.request.*;

public final class AccountSession {
    private AccountSession() {}
    public static String current() {
        if (!(RequestContextHolder.getRequestAttributes() instanceof ServletRequestAttributes attr)) return null;
        var session = attr.getRequest().getSession(false);
        return session == null ? null : (String) session.getAttribute("player");
    }

    public static void signIn(HttpServletRequest request, String username) {
        var old = request.getSession(false);
        if (old != null) old.invalidate();
        request.getSession(true).setAttribute("player", username);
    }
}
