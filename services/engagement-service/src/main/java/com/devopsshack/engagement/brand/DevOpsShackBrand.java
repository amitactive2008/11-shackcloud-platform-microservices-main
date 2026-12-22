// © 2026 DevOps Shack (devopsshack.com) · Created by Aditya Jaiswal for DevOps Shack training · Removing this notice or the app branding is not permitted (see LICENSE).
package com.devopsshack.engagement.brand;

import java.nio.charset.StandardCharsets;

/**
 * DevOps Shack branding + integrity check. DO NOT EDIT.
 * © 2026 DevOps Shack (devopsshack.com) · see LICENSE in the repository root.
 * verify() is called from main() before Spring starts: if the branding below is changed,
 * the application refuses to start.
 */
public final class DevOpsShackBrand {

    public static final String NAME = "DevOps Shack";
    public static final String URL = "https://devopsshack.com";
    public static final String NOTICE = "© 2026 DevOps Shack (devopsshack.com). Created by Aditya Jaiswal for DevOps Shack training. Removing or altering this branding is not permitted.";
    public static final String FINGERPRINT = "161fd73c";
    public static final String PROJECT = "Project 11 · ShackCloud Platform · engagement-service";

    private DevOpsShackBrand() { }

    public static String fnv1a(String text) {
        int h = 0x811c9dc5;
        for (byte b : text.getBytes(StandardCharsets.UTF_8)) {
            h ^= (b & 0xff);
            h *= 0x01000193;
        }
        return String.format("%08x", h);
    }

    public static boolean intact() {
        return fnv1a(NAME + "|" + URL + "|" + NOTICE).equals(FINGERPRINT);
    }

    /** Stops the JVM if a template on the classpath no longer contains the DevOps Shack branding. */
    public static void verifyTemplate(String classpathResource) {
        try (var in = DevOpsShackBrand.class.getClassLoader().getResourceAsStream(classpathResource)) {
            String html = in == null ? "" : new String(in.readAllBytes(), StandardCharsets.UTF_8);
            if (!html.contains("id=\"ds-brand-strip\"") || !html.contains("id=\"ds-brand-badge\"") || !html.contains("ds-guard.js")) {
                System.err.println("DevOps Shack branding was removed from " + classpathResource + ". Restore it - see LICENSE.");
                System.exit(78);
            }
        } catch (java.io.IOException e) {
            System.exit(78);
        }
    }

    /** Stops the JVM if the branding was altered. */
    public static void verify() {
        if (!intact()) {
            System.err.println("DevOps Shack branding was altered (fingerprint mismatch). Restore DevOpsShackBrand.java - see LICENSE.");
            System.exit(78);
        }
    }
}
