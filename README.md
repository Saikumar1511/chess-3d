# 3D Animal Chess – An Immersive 3D Chess Experience

**A modern chess application that transforms traditional 2D chess into an interactive 3D animal-themed battlefield, featuring realistic 3D characters, animations, sound effects, and multiplayer gameplay.**

## Accounts and game history

Choose **Sign in** in the lobby, then **Create account**. Usernames use 3 to 24 letters, digits or underscores and are saved in lowercase. Passwords must contain 12 to 128 characters. Select your username to edit your bio or sign out. There is no email or password recovery service in this release.

Online seats belong to the account signed in when the player creates or joins the game. Sign in on another device to resume or review from **Your games**. Guest seats stay in the original browser. A matching display name alone never claims a previous seat. The original browser holds the private invitation link while waiting for the second player.

Games between two signed-in players count toward wins, losses, draws and Elo. Players start at 1200 with K=32. The server records the result once, including resignations, agreed draws and timeouts. Rematches are separate games. Finished local and computer games started while signed in are archived for review after syncing. Unfinished local games remain in the browser and local results never affect Elo.

## Production deployment

See [DEPLOYMENT.md](DEPLOYMENT.md) for the production Docker Compose stack, setup checks, upgrades and backups. The Kafka development stack remains separate.

## MySQL configuration

Set `SPRING_DATASOURCE_PASSWORD` in the backend process environment or your IDE's
local run configuration. Spring Boot also accepts `SPRING_DATASOURCE_URL` and
`SPRING_DATASOURCE_USERNAME` to override the local defaults.

For local development you can instead put `spring.datasource.password=...`
in the Git-ignored `chess-local.properties` in the backend process working
directory (normally `backend/`). Use a new password for any account that
used the previously committed value. Keep database secrets out of Vite.

## Multiplayer networking

For testing on a trusted local network, start Spring Boot on the host computer.
In `frontend`, run `npm run dev -- --host 0.0.0.0`. Open the Network URL
printed by Vite on both devices. Allow the Vite port through the host's private
network firewall if needed. Keep the development server off the public internet.

The browser uses `/api` on the current origin. Vite forwards these requests to
Spring Boot on the host's loopback port 8080. To change this destination,
copy `frontend/.env.example` to `frontend/.env.local`, edit `API_PROXY_TARGET`
and restart Vite.

For production, serve `frontend/dist` over HTTPS and reverse proxy `/api/**`
to Spring Boot, preserving the path, public host, scheme and authorization
header. Configure forwarded headers on the trusted proxy and backend if TLS
terminates at the proxy. The Vite proxy is not bundled into the static build.

For separate same-site origins using HTTPS, set `VITE_API_BASE_URL=https://api.example.com/api`
before building the frontend and set `CHESS_ALLOWED_ORIGINS=https://chess.example.com`
in the Spring Boot environment before startup. Use the actual addresses.
Multiple frontend origins can be comma-separated. Include any nonstandard
ports and omit paths and trailing slashes from origins.

## 1. Introduction

Chess has traditionally been played on a two-dimensional board using symbolic pieces such as pawns, rooks, knights, bishops, queens, and kings.

**3D Animal Chess** aims to transform this traditional experience into an immersive three-dimensional game.

Instead of representing chess pieces using conventional shapes, this application introduces realistic, animal-inspired 3D characters. Each chess piece will have its own visual identity, movements, animations, and sound effects.

Imagine playing chess where:

- Soldiers move across the battlefield instead of ordinary pawns.
- A horse physically moves across the board instead of a traditional knight.
- A camel represents the bishop.
- The king and queen appear as distinctive royal animal characters.
- Characters perform movement animations when changing positions.
- When one character captures another, an attack or defeat animation plays with appropriate sound effects.
- The chessboard looks like a miniature 3D battlefield rather than a flat playing surface.

The objective is to combine the strategy and rules of traditional chess with the visual experience of a 3D animated game.

The original chess rules, movements, and winning conditions remain unchanged. Only the way players experience the game is transformed.

---

## 2. Project Objectives

The primary objectives are:

1. Transform traditional 2D chess into a fully interactive 3D chess application.
2. Replace conventional chess-piece models with realistic animal-inspired 3D characters.
3. Introduce character animations for movement, idle states, captures, and other gameplay events.
4. Integrate appropriate sound effects for character movements and captures.
5. Implement the complete standard chess rule system.
6. Develop a scalable backend using Java and Spring Boot.
7. Use MySQL for persistent game and player information.
8. Introduce Kafka for asynchronous, event-driven processing.
9. Use Docker and Docker Compose for containerized development and deployment.
10. Implement automated build and deployment workflows using Jenkins.
11. Explore Kubernetes for container orchestration and AWS for cloud deployment.
12. Develop the application as a practical full-stack learning project, understanding each technology through real implementation.

---

## 3. Game Concept and Chess Piece Representation

The application will preserve the standard six chess-piece types while giving each piece a suitable 3D animal or character representation.

The animal designs should look realistic, recognizable, and appropriate for their chess roles.

### 3.1 Proposed character mapping

| Chess piece | 3D character concept                                   | Chess responsibility                 |
| ----------- | ------------------------------------------------------ | ------------------------------------ |
| Pawn        | Monkey                                                 | Basic foot soldier                   |
| Rook        | Elephant                                               | Defensive piece                      |
| Knight      | Horse                                                  | L-shaped movement                    |
| Bishop      | Camel                                                  | Diagonal movement                    |
| Queen       | Tiger                                                  | Most versatile movement              |
| King        | Lion                                                   | Protect the king and avoid checkmate |

The final character designs will be selected based on visual suitability and consistency across both teams.

### 3.2 Character design requirements

Every character should have:

- A recognizable 3D model.
- Appropriate materials, textures, and proportions.
- A consistent size relative to the chessboard.
- Distinct appearances for both opposing teams.
- A clear visual identity that allows players to identify its chess role.
- Animations appropriate to the character.

The models should be detailed enough to look attractive while remaining optimized for smooth gameplay.

### 3.3 Character animations

Characters should not behave like static chess objects.

Planned animations include:

| Animation      | Behaviour                                                                  |
| -------------- | -------------------------------------------------------------------------- |
| Idle           | Character performs subtle movements while standing on a square             |
| Movement       | Character moves naturally to another square                                |
| Walking        | Characters such as soldiers and camels perform suitable walking animations |
| Horse movement | Horse performs appropriate movement animation                              |
| Attack         | Capturing character performs an attack animation where appropriate         |
| Defeat         | Captured character performs a defeat animation                             |
| Victory        | Special animation when a game is won                                       |

Capture animations should be visually engaging without graphic violence.

---

## 4. Sound Effects and Audio Experience

Sound is an important part of the gameplay experience.

Every meaningful action should have an appropriate audio response.

### Planned sound events

- Character movement.
- Footsteps.
- Horse movement and neighing.
- Camel movement and suitable animal sounds.
- Soldier movement.
- Capture and impact sounds.
- Check notification.
- Checkmate notification.
- Game victory and defeat.

Sound effects should be synchronized with animations.

For example, when a horse moves to capture an opponent's piece:

1. The player selects the horse.
2. The player selects the destination square.
3. The backend validates the move.
4. The horse performs its movement or attack animation.
5. The captured character performs a defeat animation.
6. Appropriate sound effects are played.
7. The board displays the updated game state.

The application should also provide sound settings, including mute and volume controls.

---

## 5. Chess Gameplay and Rules

Although the visual presentation will be different, the application must follow standard chess rules.

The game will support:

- Standard 8 × 8 chessboard.
- Two opposing players.
- Pawn movement and promotion.
- Rook movement.
- Knight movement.
- Bishop movement.
- Queen movement.
- King movement.
- Legal move validation.
- Capturing opponent pieces.
- Check detection.
- Checkmate detection.
- Stalemate detection.
- Castling.
- En passant.
- Draw conditions.
- Turn management.
- Move history.

The backend will be responsible for authoritative move validation and game-state management.

The frontend will display the result of the validated moves through 3D animations and sound effects.

---

## 6. Technology Stack

The application will use a modern full-stack architecture.

| Technology                  | Role in the project                                    |
| --------------------------- | ------------------------------------------------------ |
| Java 21                     | Backend programming language                           |
| Spring Boot                 | Backend framework and application services             |
| Spring Web                  | REST API development                                   |
| Spring Data JPA / Hibernate | Database interaction                                   |
| React JS                    | Frontend application                                   |
| HTML5                       | Application structure                                  |
| CSS3                        | Styling and responsive layout                          |
| JavaScript                  | Frontend logic and interactions                        |
| Three.js                    | 3D graphics rendering                                  |
| React Three Fiber           | Three.js integration with React                        |
| Blender                     | 3D animal modelling, rigging, and animation            |
| MySQL                       | Persistent data storage                                |
| Apache Kafka                | Event-driven communication and asynchronous processing |
| Docker                      | Application containerization                           |
| Docker Compose              | Local multi-container environment                      |
| Git                         | Source control                                         |
| GitHub                      | Source code hosting and collaboration                  |
| Jenkins                     | Continuous integration and continuous delivery         |
| Kubernetes                  | Container orchestration                                |
| AWS                         | Cloud infrastructure and deployment                    |

Additional libraries can be introduced when required, including:

- Drei for React Three Fiber utilities.
- Howler.js or Web Audio API for audio management.
- Zustand for frontend state management.
- Spring WebSocket for real-time multiplayer communication.
- JUnit and Mockito for backend testing.

---

## 7. Application Architecture

The application follows a frontend-backend architecture, with separate responsibilities for rendering, game logic, persistence, and asynchronous processing.

### High-level architecture

```text
                         PLAYERS
                            |
                            v
                    REACT APPLICATION
                  HTML / CSS / JAVASCRIPT
                            |
             +--------------+--------------+
             |              |              |
             v              v              v
         THREE.JS         AUDIO         GAME UI
         3D BOARD         ENGINE        CONTROLS
         ANIMAL MODELS    SOUNDS        GAME STATE
         ANIMATIONS
             |
             |
             v
             REST API / WEBSOCKET
             |
             v
                  SPRING BOOT BACKEND
             +--------------------------+
             |                          |
             |       GAME ENGINE        |
             |                          |
             |  Chess Rule Validation   |
             |  Player Management       |
             |  Game Management         |
             |  Move Management         |
             |  Game State Management   |
             |                          |
             +------------+-------------+
                          |
                +---------+---------+
                |                   |
                v                   v
              MYSQL                KAFKA
           Game Records         Game Events
           Player Data          Async Processing
           Move History         Notifications
                               Analytics
                |
                v
          FUTURE SERVICES
          WebSocket Multiplayer

             INFRASTRUCTURE
        +------------------------+
        | Docker                 |
        | Docker Compose         |
        | Jenkins                |
        | Kubernetes             |
        | AWS                    |
        +------------------------+
```

### 7.1 Frontend architecture

React manages the user interface and player interactions.

Three.js, integrated through React Three Fiber, manages the 3D environment.

Frontend responsibilities:

- Display the chessboard.
- Render animal characters.
- Handle piece selection.
- Display possible moves.
- Animate character movement.
- Play sound effects.
- Display game status and move history.
- Communicate with backend APIs.
- Handle camera controls and user settings.

### 7.2 3D rendering architecture

Three.js manages the graphical environment.

Responsibilities:

- 3D chessboard creation.
- Animal model loading.
- Model positioning.
- Camera and lighting.
- Materials and textures.
- Character animations.
- Capture effects.
- Scene optimization.

Blender will be used to create or customize the animal models and prepare animation assets.

GLB/glTF will be the preferred asset format for transferring models from Blender to the frontend.

### 7.3 Backend architecture

Spring Boot manages the core application logic.

Responsibilities:

- Game creation and management.
- Player and turn management.
- Chess move validation.
- Capture validation.
- Game-state updates.
- Move history.
- Game result management.
- REST API development.
- WebSocket communication for multiplayer.
- Kafka event publishing and consumption.

The backend is the authoritative source of truth for the game. Frontend animations must reflect accepted backend game events.

### 7.4 Database architecture

MySQL stores persistent information.

Potential entities include:

- Player
- Game
- GamePlayer
- Move
- GameResult

The database will maintain game history and other information required by the application.

### 7.5 Kafka architecture

Apache Kafka supports asynchronous event processing.

Example:

When a player captures another piece:

1. Spring Boot validates the move.
2. The game state is updated.
3. The move is saved in MySQL.
4. A `PIECE_CAPTURED` event can be published to Kafka.
5. Background consumers can process the event for analytics, notifications, or auditing.

Kafka will be used where asynchronous processing provides value. It will not replace the synchronous chess validation process or the frontend animation system.

### 7.6 Docker architecture

Docker packages application components into containers.

Docker Compose manages the local development environment and allows services such as MySQL and Kafka to run together.

The backend and frontend can also be containerized as the application evolves.

### 7.7 Jenkins architecture

Jenkins automates the software delivery process.

A future CI/CD pipeline can:

1. Retrieve code from GitHub.
2. Compile the Java backend.
3. Execute backend tests.
4. Install frontend dependencies.
5. Build the React application.
6. Build Docker images.
7. Publish images to a registry.
8. Deploy the application.

### 7.8 Kubernetes and AWS

Kubernetes will manage application containers and their deployment when orchestration becomes necessary.

AWS can provide the cloud infrastructure for hosting the application, database, and supporting services.

These technologies belong to the deployment and operations layer rather than the core chess gameplay logic.

---

## 8. Gameplay Request Flow

A normal player move follows this process:

```text
Player selects a 3D character
              |
              v
Frontend identifies chess position
              |
              v
Player selects destination square
              |
              v
React sends move request
              |
              v
Spring Boot receives the request
              |
              v
Chess rules and game state validation
              |
         +----+----+
         |         |
       Invalid   Valid
         |         |
         v         v
    Return error  Update game state
                   |
                   v
              Save move in MySQL
                   |
                   v
              Publish event if needed
                   |
                   v
              Return accepted move
                   |
                   v
              React updates scene
                   |
             +-----+------+
             |            |
             v            v
         Animation     Sound effect
             |            |
             +-----+------+
                   |
                   v
             Updated 3D board
```

For online multiplayer, WebSocket communication will synchronize accepted moves between both players.

---

## 9. Proposed Project Structure

```text
3d-animal-chess/
|
+-- backend/
|   +-- src/
|   |   +-- main/
|   |   |   +-- java/
|   |   |   |   +-- config/
|   |   |   |   +-- controller/
|   |   |   |   +-- service/
|   |   |   |   +-- domain/
|   |   |   |   +-- repository/
|   |   |   |   +-- dto/
|   |   |   |   +-- messaging/
|   |   |   +-- resources/
|   |   +-- test/
|   +-- pom.xml
|
+-- frontend/
|   +-- public/
|   |   +-- models/
|   |   +-- sounds/
|   +-- src/
|       +-- components/
|       +-- features/
|       +-- scenes/
|       +-- hooks/
|       +-- services/
|       +-- store/
|       +-- assets/
|       +-- App.jsx
|       +-- main.jsx
|
+-- docker-compose.yml
+-- .env.example
+-- .gitignore
+-- README.md
```

This is a proposed organization. The actual folder structure may evolve as features are implemented.

---

## 10. API and Communication Design

The frontend and backend will communicate using REST APIs for normal application operations.

Potential API endpoints:

| Method | Endpoint                     | Purpose                     |
| ------ | ---------------------------- | --------------------------- |
| POST   | `/api/games`                 | Create a new game           |
| GET    | `/api/games/{gameId}`        | Retrieve game information   |
| POST   | `/api/games/{gameId}/moves`  | Submit a chess move         |
| GET    | `/api/games/{gameId}/moves`  | Retrieve move history       |
| POST   | `/api/games/{gameId}/resign` | Resign from a game          |
| GET    | `/api/players/{playerId}`    | Retrieve player information |
| GET    | `/api/health`                | Backend health check        |

These are proposed API contracts and can be adjusted during implementation.

For real-time multiplayer, WebSocket will be introduced to transmit game updates between connected players.

---

## 11. Security and Reliability

The application should follow standard backend security practices.

- Validate all player requests.
- Validate chess moves on the server.
- Prevent unauthorized game modifications.
- Protect player and game information.
- Store passwords securely if user accounts are introduced.
- Keep database credentials and secrets outside source control.
- Handle duplicate or repeated move requests safely.
- Maintain consistent game state.
- Handle network failures and player disconnections.

The frontend should never be trusted as the authority for deciding whether a chess move is legal.

---

## 12. Testing Strategy

Testing will cover both application logic and the 3D experience.

### Backend testing

- JUnit for unit testing.
- Mockito for dependency mocking.
- Spring Boot integration testing.
- Chess move validation testing.
- Database integration testing.
- Kafka producer and consumer testing.

### Frontend testing

- React component testing.
- Chessboard interaction testing.
- Game-state testing.
- Animation trigger testing.
- Sound-effect testing.
- Browser end-to-end testing.

### Game correctness

Special attention should be given to:

- Legal and illegal moves.
- Check and checkmate.
- Stalemate.
- Castling.
- En passant.
- Pawn promotion.
- Turn management.
- Capture handling.

---

## 13. Performance and Asset Optimization

The application should provide smooth gameplay without requiring unnecessarily powerful hardware.

Important considerations:

- Optimize 3D model polygon counts.
- Compress textures and models where appropriate.
- Reuse geometry and materials.
- Load models efficiently.
- Avoid unnecessary scene updates.
- Keep animations lightweight.
- Avoid loading every asset at application startup.
- Optimize audio files.
- Profile rendering performance.
- Provide graphics settings if required.

---

## 14. Development Philosophy

This project follows a **Learning While Building** approach.

Rather than learning every technology independently, each technology will be explored while implementing a real application feature.

Examples:

| Feature being implemented      | Technologies learned                |
| ------------------------------ | ----------------------------------- |
| Creating chess screens         | HTML, CSS, JavaScript, React        |
| Building a 3D chessboard       | Three.js, React Three Fiber         |
| Creating animal characters     | Blender, 3D modelling, GLB          |
| Implementing chess gameplay    | Java, Spring Boot, chess algorithms |
| Saving games                   | MySQL, Spring Data JPA, Hibernate   |
| Processing background events   | Apache Kafka                        |
| Packaging application services | Docker, Docker Compose              |
| Automating builds              | Jenkins                             |
| Managing deployments           | Kubernetes                          |
| Cloud hosting                  | AWS                                 |

The goal is to understand not only how to use each technology, but also:

- Why it is needed.
- What problem it solves.
- How it communicates with other components.
- Where it belongs in the application architecture.
- How it contributes to the complete system.

Every technology should serve a meaningful application requirement.

---

## 15. Future Scope

The architecture should allow the game to grow beyond its initial local gameplay experience.

Possible future enhancements:

- Online multiplayer with friends.
- Computer-controlled opponents.
- Different animal and battlefield themes.
- Customizable chess characters.
- Multiple 3D environments.
- Advanced character animations.
- Game replay and move analysis.
- Player rankings and leaderboards.
- Tournaments.
- Mobile-friendly gameplay.
- Cloud-hosted multiplayer services.

---

## 16. Project Identity

**Project Name:** 3D Animal Chess

**Project Category:** Interactive 3D Game / Full-Stack Web Application

**Core Concept:** Traditional chess presented through realistic 3D animal-inspired chess characters.

**Gameplay:** Standard chess rules with animated characters, movement sounds, capture effects, and an immersive 3D board.

**Frontend:** React, JavaScript, Three.js, React Three Fiber.

**Backend:** Java 21, Spring Boot.

**Database:** MySQL.

**Messaging:** Apache Kafka.

**Infrastructure and DevOps:** Docker, Docker Compose, Jenkins, Kubernetes, and AWS.

**Development Approach:** Learn while building a complete, real-world application.

---

## Conclusion

3D Animal Chess is an attempt to bring a new visual and interactive experience to one of the world's most familiar strategy games.

The application combines traditional chess strategy with realistic 3D animal characters, natural movements, animations, and sound effects.

Behind the visual experience, it uses a modern full-stack architecture involving React, Three.js, Java, Spring Boot, MySQL, Kafka, Docker, Jenkins, and Kubernetes.

The ultimate goal is to build a complete, scalable, and enjoyable 3D chess application while gaining practical experience with modern software development technologies.

**Traditional chess rules. A living 3D battlefield. Realistic animal characters. An immersive chess experience.**
