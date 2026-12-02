package com.cyclerental;

import com.sun.net.httpserver.HttpExchange;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.net.URLEncoder;
import java.util.Base64;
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
 * Real email goes through the Gmail API (HTTPS, works on hosts that block
 * SMTP like Render's free tier), or through the Brevo HTTPS API. With neither
 * configured, or if sending fails, the code is returned in the API response
 * (field "demoCode") so the website shows it on screen, and it is printed on
 * the server console.
 *
 * Switches (environment variables):
 *   EMAIL_VERIFICATION=off   turns the whole feature off (register logs in at once,
 *                            as before). The smoke-test scripts use this.
 *   GMAIL_REFRESH_TOKEN      OAuth refresh token with the gmail.send scope. When set
 *                            (with the three below), codes are emailed from her Gmail.
 *   GMAIL_CLIENT_ID          OAuth client ID from Google Cloud.
 *   GMAIL_CLIENT_SECRET      OAuth client secret from Google Cloud.
 *   GMAIL_SENDER             the Gmail address the mail is sent from.
 *   BREVO_API_KEY            Brevo API key, used when Gmail is not configured.
 *   BREVO_SENDER_EMAIL       sender address verified in Brevo.
 *   BREVO_SENDER_NAME        sender name, default "Campus Cycle Rental".
 *   VERIFY_SHOW_CODE         "true"/"false". Default: on with no email service, off with one.
 */
public final class Verification {

    static final boolean ENABLED = !"off".equalsIgnoreCase(Db.env("EMAIL_VERIFICATION", "on"));
    static final String GMAIL_CLIENT_ID = Db.env("GMAIL_CLIENT_ID", "");
    static final String GMAIL_CLIENT_SECRET = Db.env("GMAIL_CLIENT_SECRET", "");
    static final String GMAIL_REFRESH_TOKEN = Db.env("GMAIL_REFRESH_TOKEN", "");
    static final String GMAIL_SENDER = Db.env("GMAIL_SENDER", "");
    static final String BREVO_KEY = Db.env("BREVO_API_KEY", "");
    static final String BREVO_SENDER_EMAIL = Db.env("BREVO_SENDER_EMAIL", "");
    static final String BREVO_SENDER_NAME = Db.env("BREVO_SENDER_NAME", "Campus Cycle Rental");
    static final boolean SHOW_CODE = !"false".equalsIgnoreCase(Db.env("VERIFY_SHOW_CODE", BREVO_KEY.isEmpty() && GMAIL_REFRESH_TOKEN.isEmpty() ? "true" : "false"));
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

    /** Emails the code, trying Gmail first, then Brevo. Returns true only when a service accepted it. */
    private static boolean deliver(String email, String code) {
        if (!GMAIL_REFRESH_TOKEN.isEmpty() && sendViaGmail(email, code)) return true;
        if (!BREVO_KEY.isEmpty() && !BREVO_SENDER_EMAIL.isEmpty() && sendViaBrevo(email, code)) return true;
        System.out.println("[verify] code for " + email + " is " + code + " (no email service worked, showing on screen)");
        return false;
    }

    /** Sends the code from her Gmail through the Gmail API. Returns true when accepted. */
    private static boolean sendViaGmail(String email, String code) {
        try {
            String form = "client_id=" + URLEncoder.encode(GMAIL_CLIENT_ID, StandardCharsets.UTF_8)
                + "&client_secret=" + URLEncoder.encode(GMAIL_CLIENT_SECRET, StandardCharsets.UTF_8)
                + "&refresh_token=" + URLEncoder.encode(GMAIL_REFRESH_TOKEN, StandardCharsets.UTF_8)
                + "&grant_type=refresh_token";
            HttpRequest tokenReq = HttpRequest.newBuilder(URI.create("https://oauth2.googleapis.com/token"))
                .header("content-type", "application/x-www-form-urlencoded")
                .POST(HttpRequest.BodyPublishers.ofString(form))
                .build();
            HttpResponse<String> tokenRes = HttpClient.newHttpClient().send(tokenReq, HttpResponse.BodyHandlers.ofString());
            String accessToken = jsonField(tokenRes.body(), "access_token");
            if (tokenRes.statusCode() != 200 || accessToken == null) {
                System.out.println("[verify] Gmail token refresh failed " + tokenRes.statusCode() + ": " + tokenRes.body());
                return false;
            }
            String mime = "From: " + GMAIL_SENDER + "\r\nTo: " + email
                + "\r\nSubject: Your Campus Cycle Rental code"
                + "\r\nContent-Type: text/plain; charset=UTF-8"
                + "\r\n\r\nYour verification code is " + code + ". It expires in 15 minutes.";
            String raw = Base64.getUrlEncoder().withoutPadding().encodeToString(mime.getBytes(StandardCharsets.UTF_8));
            HttpRequest sendReq = HttpRequest.newBuilder(URI.create("https://gmail.googleapis.com/gmail/v1/users/me/messages/send"))
                .header("content-type", "application/json")
                .header("authorization", "Bearer " + accessToken)
                .POST(HttpRequest.BodyPublishers.ofString("{\"raw\":\"" + raw + "\"}"))
                .build();
            HttpResponse<String> sendRes = HttpClient.newHttpClient().send(sendReq, HttpResponse.BodyHandlers.ofString());
            if (sendRes.statusCode() >= 200 && sendRes.statusCode() < 300) {
                System.out.println("[verify] emailed code to " + email + " via Gmail");
                return true;
            }
            System.out.println("[verify] Gmail send failed " + sendRes.statusCode() + ": " + sendRes.body());
        } catch (Exception e) {
            System.out.println("[verify] could not send via Gmail to " + email + ": " + e.getMessage());
        }
        return false;
    }

    /** Pulls a simple string field out of a small JSON object. */
    private static String jsonField(String json, String field) {
        if (json == null) return null;
        String key = "\"" + field + "\"";
        int i = json.indexOf(key);
        if (i < 0) return null;
        int colon = json.indexOf(':', i + key.length());
        int start = json.indexOf('"', colon + 1);
        if (start < 0) return null;
        int end = json.indexOf('"', start + 1);
        return end < 0 ? null : json.substring(start + 1, end);
    }

    /** Sends the code through Brevo. Returns true when accepted. */
    private static boolean sendViaBrevo(String email, String code) {
        try {
            String json = "{"
                + "\"sender\":{\"email\":\"" + esc(BREVO_SENDER_EMAIL) + "\",\"name\":\"" + esc(BREVO_SENDER_NAME) + "\"},"
                + "\"to\":[{\"email\":\"" + esc(email) + "\"}],"
                + "\"subject\":\"Your Campus Cycle Rental code\","
                + "\"textContent\":\"Your verification code is " + code + ". It expires in 15 minutes.\""
                + "}";
            HttpRequest req = HttpRequest.newBuilder(URI.create("https://api.brevo.com/v3/smtp/email"))
                .header("accept", "application/json")
                .header("content-type", "application/json")
                .header("api-key", BREVO_KEY)
                .POST(HttpRequest.BodyPublishers.ofString(json))
                .build();
            HttpResponse<String> res = HttpClient.newHttpClient().send(req, HttpResponse.BodyHandlers.ofString());
            if (res.statusCode() >= 200 && res.statusCode() < 300) {
                System.out.println("[verify] emailed code to " + email);
                return true;
            }
            System.out.println("[verify] Brevo returned " + res.statusCode() + " for " + email + ": " + res.body());
        } catch (Exception e) {
            System.out.println("[verify] could not send email to " + email + ": " + e.getMessage());
        }
        return false;
    }

    /** Minimal JSON string escaping for the sender fields. */
    private static String esc(String s) {
        return s.replace("\\", "\\\\").replace("\"", "\\\"");
    }

    /** Replaces any older code for the user with a fresh one and returns the response fields. */
    static Map<String, Object> issue(long userId, String email) {
        String code = String.format("%06d", RANDOM.nextInt(1000000));
        Db.execute("DELETE FROM email_codes WHERE user_id = ?", userId);
        Db.execute("INSERT INTO email_codes (user_id, code_hash, attempts, expires_at, created_at) VALUES (?, ?, 0, ?, ?)",
            userId, sha256(userId + ":" + code),
            format(System.currentTimeMillis() + EXPIRY_MINUTES * 60_000L), Auth.nowString());
        boolean emailed = deliver(email, code);
        Map<String, Object> out = new HashMap<>();
        out.put("verifyRequired", true);
        out.put("email", email);
        out.put("expiresInMinutes", EXPIRY_MINUTES);
        out.put("resendWaitSeconds", RESEND_WAIT_SECONDS);
        if (SHOW_CODE || !emailed) out.put("demoCode", code);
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
