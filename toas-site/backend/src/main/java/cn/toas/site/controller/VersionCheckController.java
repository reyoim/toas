package cn.toas.site.controller;

import cn.toas.site.service.SiteReleaseService;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
public class VersionCheckController {

    private final SiteReleaseService service;

    public VersionCheckController(SiteReleaseService service) {
        this.service = service;
    }

    @GetMapping("/checkversion")
    public Map<String, Object> checkVersion(
            @RequestParam(value = "version", required = false) String version,
            @RequestParam(value = "currentVersion", required = false) String currentVersion) {
        String current = version != null && !version.isBlank() ? version : currentVersion;
        if (current == null || current.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "缺少 version 参数");
        }
        return service.checkVersion(current);
    }
}
