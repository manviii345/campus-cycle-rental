package com.cyclerental;

import com.sun.net.httpserver.HttpExchange;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.HashMap;
import java.util.Map;

/**
 * Email verification with a 6-digit code.
 *
 * DEMO MODE: no email is sent yet. The code is returned in the API response
 * (field "demoCode") so the website can show it on screen, and it is also
 * printed on the server console. To send real email later, change only
 * deliver() below - everything else stays the same.
 *
 * Switches (environment variables):
 *   EMAIL_VERIFICATION=off   turns the whole feature off (register logs in at once,
 *                            as before). The smoke-test scripts use this.
 *   VERIFY_SHOW_CODE=false   stops returning the code in the response.
 */
public final class Verification {

    static final boolean ENABLED = !"off".equalsIgnoreCase(Db.env("EMAIL_VERIFICATION", "on"));
    static final boolean SHOW_CODE = !"false".equalsIgnoreCase(Db.env("VERIFY_SHOW_CODE", "true"));
    static final int EXPIRY_MINUTES = 15;
    static final int RESEND_WAIT_SECONDS = 30;
    static final int MAX_ATTEMPTS = 5;

    private static final SecureRandom RANDOM = new SecureRandom();

    private Verification() {}

    private static String format(long millis) {
        return new SimpleDateFormat("yyyy-MM-dd HH:mm:ss").format(new Date(millis));
    }

    private static String sha256(String text) {
        try {
            byte[] d = MessageDigest.getInstance("SHA-256").digest(text.getBytes(StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder();
            for (byte b : d) sb.append(String.format("%02x", b));
            return sb.toString();
        } catch (Exception e) {
            throw new IllegalStateException("SHA-256 not available", e);
        }
    }

    /** Where a real email would be sent. For now it only prints to the server console. */
    private static void deliver(String email, String code) {
        System.out.println("[verify] code for " + email + " is " + code + " (demo mode, no email sent)");
    }

    /** Replaces any older code for the user with a fresh one and returns the response fields. */
    static Map<String, Object> issue(long userId, String email) {
        String code = String.format("%06d", RANDOM.nextInt(1000000));
        Db.execute("DELETE FROM email_codes WHERE user_id = ?", userId);
        Db.execute("INSERT INTO email_codes (user_id, code_hash, attempts, expires_at, created_at) VALUES (?, ?, 0, ?, ?)",
            userId, sha256(userId + ":" + code),
            format(System.currentTimeMillis() + EXPIRY_MINUTES * 60_000L), Auth.nowString());
        deliver(email, code);
        Map<String, Object> out = new HashMap<>();
        out.put("verifyRequired", true);
        out.put("email", email);
        out.put("expiresInMinutes", EXPIRY_MINUTES);
        out.put("resendWaitSeconds", RESEND_WAIT_SECONDS);
        if (SHOW_CODE) out.put("demoCode", code);
        return out;
    }

    /** POST /api/auth/verify  {email, code} - on success the user is verified and logged in. */
    public static void verify(HttpExchange ex) throws Exception {
        Map<String, Object> body = Api.bodyJson(ex);
        String email = Json.str(body, "email").toLowerCase();
        String code = Json.str(body, "code");

        Map<String, Object> user = Db.queryOne("SELECT * FROM users WHERE email = ?", email);
        if (user == null) throw new ApiException(404, "No account found for this email");
        long userId = Auth.userId(user);

        if (((Number) user.get("email_verified")).intValue() == 1) {
            throw new ApiException(409, "This email is already verified. Please log in.");
        }
        Map<String, Object> row = Db.queryOne("SELECT * FROM email_codes WHERE user_id = ?", userId);
        if (row == null) throw new ApiException(400, "No active code. Please request a new one.");
        if (row.get("expires_at").toString().compareTo(Auth.nowString()) < 0) {
            throw new ApiException(400, "This code has expired. Please request a new one.");
        }
        int attempts = ((Number) row.get("attempts")).intValue();
        if (attempts >= MAX_ATTEMPTS) {
            throw new ApiException(429, "Too many wrong attempts. Please request a new code.");
        }

        boolean match = MessageDigest.isEqual(
            sha256(userId + ":" + code).getBytes(StandardCharsets.UTF_8),
            row.get("code_hash").toString().getBytes(StandardCharsets.UTF_8));
        if (!match) {
            Db.execute("UPDATE email_codes SET attempts = attempts + 1 WHERE user_id = ?", userId);
            throw new ApiException(400, "That code is not correct");
        }

        Db.execute("UPDATE users SET email_verified = 1 WHERE id = ?", userId);
        Db.execute("DELETE FROM email_codes WHERE user_id = ?", userId);
        Map<String, Object> response = new HashMap<>();
        response.put("token", Auth.createSession(userId));
        response.put("user", AuthHandlers.publicSelf(Db.queryOne("SELECT * FROM users WHERE id = ?", userId)));
        Api.sendJson(ex, 200, response);
    }

    /** POST /api/auth/resend  {email} - sends a new code (at most one every 30 seconds). */
    public static void resend(HttpExchange ex) throws Exception {
        Map<String, Object> body = Api.bodyJson(ex);
        String email = Json.str(body, "email").toLowerCase();

        Map<String, Object> user = Db.queryOne("SELECT * FROM users WHERE email = ?", email);
        if (user == null) throw new ApiException(404, "No account found for this email");
        if (((Number) user.get("email_verified")).intValue() == 1) {
            throw new ApiException(409, "This email is already verified. Please log in.");
        }
        long userId = Auth.userId(user);
        Map<String, Object> last = Db.queryOne("SELECT created_at FROM email_codes WHERE user_id = ?", userId);
        if (last != null && last.get("created_at").toString().compareTo(format(System.currentTimeMillis() - RESEND_WAIT_SECONDS * 1000L)) > 0) {
            throw new ApiException(429, "Please wait a few seconds before asking for another code");
        }
        Api.sendJson(ex, 200, issue(userId, email));
    }
}
