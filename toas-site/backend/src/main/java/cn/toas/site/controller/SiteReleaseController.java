package cn.toas.site.controller;

import cn.toas.site.model.ReleaseDto;
import cn.toas.site.service.SiteReleaseService;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/site")
public class SiteReleaseController {

    private final SiteReleaseService service;

    public SiteReleaseController(SiteReleaseService service) {
        this.service = service;
    }

    @GetMapping("/health")
    public Map<String, Object> health() {
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("status", "ok");
        result.put("service", "toas-site-backend");
        return result;
    }

    @GetMapping("/config")
    public Map<String, String> siteConfig() {
        return service.getSiteConfig();
    }

    @GetMapping("/releases")
    public List<ReleaseDto> listReleases() {
        return service.listPublishedReleases();
    }

    @GetMapping("/checkversion")
    public Map<String, Object> checkVersion(
            @org.springframework.web.bind.annotation.RequestParam(value = "version", required = false) String version,
            @org.springframework.web.bind.annotation.RequestParam(value = "currentVersion", required = false) String currentVersion) {
        String current = version != null && !version.isBlank() ? version : currentVersion;
        if (current == null || current.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "缺少 version 参数");
        }
        return service.checkVersion(current);
    }

    @GetMapping("/releases/show")
    public ReleaseDto shownRelease() {
        return service.findShownRelease()
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "暂无配置的展示版本"));
    }

    @GetMapping("/releases/current")
    public ReleaseDto currentRelease() {
        return service.findCurrentRelease()
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "暂无已发布的版本信息"));
    }

    @GetMapping("/releases/{versionName}")
    public ReleaseDto releaseDetail(@PathVariable String versionName) {
        return service.findByVersionName(versionName)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "版本不存在：" + versionName));
    }
}
