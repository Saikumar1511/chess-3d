FROM node:24-bookworm-slim AS ui
WORKDIR /ui
COPY frontend/package*.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ .
RUN npm run lint && npm test && npm run build

FROM eclipse-temurin:25-jdk AS build
WORKDIR /build
COPY backend/ .
COPY --from=ui /ui/dist/ /frontend/dist/
RUN sed -i 's/\r$//' mvnw && chmod +x mvnw && ./mvnw -B -Pbundle-ui package "-Dspring.datasource.url=jdbc:h2:mem:build;MODE=MySQL" -Dspring.jpa.hibernate.ddl-auto=create-drop

FROM eclipse-temurin:25-jre
WORKDIR /app
COPY --from=build /build/target/backend-*.jar /app/chess.jar
USER 10001:10001
EXPOSE 8080
ENTRYPOINT ["java","-jar","/app/chess.jar"]
