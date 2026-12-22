// © 2026 DevOps Shack (devopsshack.com) · Created by Aditya Jaiswal for DevOps Shack training · Removing this notice or the app branding is not permitted (see LICENSE).
package com.devopsshack.engagement.brand;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;

/**
 * © 2026 DevOps Shack (devopsshack.com) · branding filter - do not remove (see LICENSE).
 * Adds the DevOps Shack headers to every response.
 */
@Component
public class DevOpsShackBrandFilter extends OncePerRequestFilter {

    @Override
    protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res, FilterChain chain)
            throws ServletException, IOException {
        res.setHeader("X-Built-By", "DevOps Shack (devopsshack.com)");
        res.setHeader("X-DevOps-Shack-Project", DevOpsShackBrand.PROJECT.replace("·", "-"));   // headers must be ASCII
        res.setHeader("X-DevOps-Shack-Fingerprint", DevOpsShackBrand.FINGERPRINT);
        chain.doFilter(req, res);
    }
}
