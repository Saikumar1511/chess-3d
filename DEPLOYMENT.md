# Deploy Animal Chess

The production stack runs one Spring Boot instance with the compiled React app, MySQL 8.4 with a persistent volume, and Caddy for HTTPS. The browser uses the same origin for the UI and API. Kafka is optional and outside this stack.

## Prepare a host

1. Choose a Linux host with Docker Engine and Docker Compose v2. Build from the repository root, including the frontend assets and Maven wrapper.
2. Point a public DNS name at the host. Allow inbound TCP 80 and 443. Keep ports 3306 and 8080 internal.
3. Create the server environment file, restrict its permissions and fill in all three values. Use the bare domain name without a scheme. Generate a different long random password for each database account. Hex strings avoid shell and Compose expansion.

```sh
umask 077
cp .env.production.example .env.production
openssl rand -hex 32
openssl rand -hex 32
```

Store the passwords in a password manager. Keep the filled file out of version control and build contexts. The MySQL image applies these credentials during initial database creation. Editing the file alone will not rotate credentials on an existing volume.

## Build and start

Run from the repository root on the intended server when ready to publish.

```sh
chess() { docker compose --env-file .env.production -f compose.production.yaml "$@"; }
chess config --quiet
chess up -d --build
chess ps
chess logs --tail=60 app web
```

The first build requires access to npm, Maven Central and JitPack. Caddy obtains the HTTPS certificate when DNS and ports are ready. The app uses the production profile and secure session cookies. A server restart requires signing in again. Keep one application replica because sessions and matchmaking coordination are in-process.

## Verify

Replace the example hostname with the configured domain.

```sh
curl -fsS https://chess.example.org/api/health
curl -fsS https://chess.example.org/api/games > /dev/null
```

Check both endpoints. The health response checks the application and the games request also exercises database access. In two independent browser profiles, register players, join a private invitation and finish a game. Check Elo, sign out, then sign in in a different browser and review the game. Check that a signed-out visitor cannot open the private game.

## Backups and upgrades

Keep encrypted off-host backups on a schedule and verify restoration on a separate host. The named MySQL volume survives container replacement. Removing the volume deletes the game and account data. Do not use the Compose option that deletes volumes when stopping the stack.

Before upgrading, save the current source revision and take a database backup. Hibernate updates the schema on startup. Test upgrades on a copy of the database before applying them to production. Run the commands below in a shell with the chess function defined.

```sh
umask 077
chess exec -T db sh -c 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" exec mysqldump -uroot --single-transaction --no-tablespaces chess_game' > chess-backup.sql
```

Check that the dump succeeded before continuing. Copy it to protected storage outside the checkout. To restore into an empty replacement database on a separate recovery host, start the database, wait for it to become healthy, then import the dump before starting the application.

```sh
chess up -d --wait db
chess exec -T db sh -c 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" exec mysql -uroot chess_game' < chess-backup.sql
chess up -d --build
```

For an upgrade, rebuild from the new revision and repeat verification. For rollback, restore the previous revision and its compatible backup on a recovery host before switching traffic.
