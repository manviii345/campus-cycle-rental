# Campus Cycle Rental - single-container deploy (Java backend serves API + built React frontend)
FROM eclipse-temurin:17-jdk
WORKDIR /app
COPY . .
# Postgres driver for hosted databases (e.g. Neon). SQLite stays the default for local runs.
ADD https://repo1.maven.org/maven2/org/postgresql/postgresql/42.7.15/postgresql-42.7.15.jar backend/lib/postgresql-42.7.15.jar
# Connection pool: reuses DB connections instead of paying ~2s per query to Neon.
ADD https://repo1.maven.org/maven2/com/zaxxer/HikariCP/5.1.0/HikariCP-5.1.0.jar backend/lib/HikariCP-5.1.0.jar
ADD https://repo1.maven.org/maven2/org/slf4j/slf4j-api/2.0.13/slf4j-api-2.0.13.jar backend/lib/slf4j-api-2.0.13.jar
RUN cd backend && javac -cp "lib/*" -d bin src/main/java/com/cyclerental/*.java \
    && mkdir -p /app/data /app/uploads
# Render injects PORT. DB_URL/SEED_DEMO are set in the Render dashboard.
ENV FRONTEND_DIR=/app/frontend/dist \
    UPLOAD_DIR=/app/uploads \
    DB_URL=jdbc:sqlite:/app/data/cyclerental.db
CMD ["java", "-cp", "backend/bin:backend/lib/*", "com.cyclerental.Main"]
