// © 2026 DevOps Shack (devopsshack.com) · Created by Aditya Jaiswal for DevOps Shack training · Removing this notice or the app branding is not permitted (see LICENSE).
package com.devopsshack.engagement.brand;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

/** © 2026 DevOps Shack (devopsshack.com) · GET /engagements/brand - do not remove (see LICENSE) */
@RestController
public class DevOpsShackBrandController {

    @GetMapping("/engagements/brand")
    public Map<String, Object> brand() {
        return Map.of("name", DevOpsShackBrand.NAME, "url", DevOpsShackBrand.URL, "notice", DevOpsShackBrand.NOTICE,
                "fingerprint", DevOpsShackBrand.FINGERPRINT, "project", DevOpsShackBrand.PROJECT, "intact", DevOpsShackBrand.intact());
    }
}
