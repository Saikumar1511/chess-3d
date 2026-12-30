package com.chess3d.backend;

import com.chess3d.backend.controller.AccountController;
import com.chess3d.backend.controller.AccountController.Credentials;
import com.chess3d.backend.dto.CreateGameRequest;
import com.chess3d.backend.service.GameService;
import com.chess3d.backend.service.GameService.OfferAction;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.web.context.request.*;
import org.springframework.web.server.ResponseStatusException;
import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest(properties = {
        "spring.datasource.url=jdbc:h2:mem:accounts;MODE=MySQL",
        "spring.datasource.username=sa", "spring.datasource.password=",
        "spring.jpa.hibernate.ddl-auto=create-drop"
})
class AccountTests {
    @Autowired AccountController accounts;
    @Autowired GameService games;

    private MockHttpServletRequest browser() {
        var request = new MockHttpServletRequest();
        RequestContextHolder.setRequestAttributes(new ServletRequestAttributes(request));
        return request;
    }

    @AfterEach void clear() { RequestContextHolder.resetRequestAttributes(); }

    @Test void loginAndPrivateSeatRecovery() {
        var original = browser();
        var login = new Credentials("saffron", "twelve-long-test");
        accounts.register(login, original);
        assertThrows(ResponseStatusException.class, () -> accounts.register(login, original));
        var host = games.createGame(new CreateGameRequest("fake", 0, true));
        assertNull(host.token());
        assertEquals("saffron", host.game().whitePlayerName());
        accounts.logout(original);
        Long id = host.game().id();
        assertThrows(ResponseStatusException.class, () -> games.requireReadable(id, null));
        var fresh = browser();
        assertThrows(ResponseStatusException.class, () ->
                accounts.login(new Credentials("saffron", "different-password"), fresh));
        accounts.login(login, fresh);
        games.requireReadable(id, null);
        assertEquals("WHITE", games.getGameById(id).orElseThrow().accountSeat());
    }

    @Test void scoreOnceAndSwapAccounts() {
        var white = browser();
        accounts.register(new Credentials("ivory", "twelve-long-test"), white);
        Long id = games.createGame(new CreateGameRequest("ivory")).game().id();
        assertThrows(ResponseStatusException.class, () -> games.joinGame(id, "alias"));
        var black = browser();
        accounts.register(new Credentials("onyx", "twelve-long-test"), black);
        assertTrue(games.joinGame(id, "alias").game().rated());
        assertEquals(16, games.finishGame(id, null, false).ratingChange());
        assertThrows(ResponseStatusException.class, () -> games.finishGame(id, null, false));
        games.offer(id, null, OfferAction.SWAP, 0);
        RequestContextHolder.setRequestAttributes(new ServletRequestAttributes(white));
        Long next = games.offer(id, null, OfferAction.ACCEPT, 1).rematchId();
        assertEquals("BLACK", games.getGameById(next).orElseThrow().accountSeat());
        var profile = (com.chess3d.backend.entity.Player.Profile) accounts.current().get("profile");
        assertEquals(1216, profile.rating());
        assertEquals(1, profile.wins());
        games.offer(next, null, OfferAction.DRAW, 0);
        RequestContextHolder.setRequestAttributes(new ServletRequestAttributes(black));
        games.offer(next, null, OfferAction.ACCEPT, 1);
        var opponent = (com.chess3d.backend.entity.Player.Profile) accounts.current().get("profile");
        assertEquals(1, opponent.draws());
        assertEquals(1, opponent.losses());
    }
}
