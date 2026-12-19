package cn.toas.site.service;

import cn.toas.site.model.ReleaseDto;
import cn.toas.site.model.ReleaseItem;
import cn.toas.site.repository.SiteConfigRepository;
import cn.toas.site.repository.SiteReleaseRepository;
import cn.toas.site.repository.SiteReleaseRepository.ReleaseRow;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.springframework.stereotype.Service;

@Service
public class SiteReleaseService {

    private static final Pattern VERSION_PATTERN = Pattern.compile("^[vV]?(\\d+(?:\\.\\d+)*)(.*)$");

    private static boolean isLegacy128BClient(String currentVersion) {
        String normalized = String.valueOf(currentVersion == null ? "" : currentVersion).trim().toLowerCase();
        if (normalized.startsWith("v")) {
            normalized = normalized.substring(1);
        }
        return "1.2.8b".equals(normalized) || "1.2.8-b".equals(normalized);
    }

    private final SiteReleaseRepository repository;
    private final SiteConfigRepository configRepository;

    public SiteReleaseService(SiteReleaseRepository repository, SiteConfigRepository configRepository) {
        this.repository = repository;
        this.configRepository = configRepository;
    }

    public Map<String, String> getSiteConfig() {
        return configRepository.findAll();
    }

    public List<ReleaseDto> listPublishedReleases() {
        List<ReleaseRow> rows = new ArrayList<>(repository.findPublishedReleases());
        rows.sort(SiteReleaseService::compareReleaseRows);
        Map<Long, List<ReleaseItem>> itemsMap = repository.findItemsByReleaseIds(
                rows.stream().map(ReleaseRow::id).toList()
        );
        return rows.stream()
                .map(row -> toDto(row, itemsMap.getOrDefault(row.id(), Collections.emptyList())))
                .toList();
    }

    public Optional<ReleaseDto> findCurrentRelease() {
        Optional<ReleaseRow> current = repository.findCurrentRelease();
        if (current.isEmpty()) {
            List<ReleaseDto> all = listPublishedReleases();
            return all.isEmpty() ? Optional.empty() : Optional.of(all.get(0));
        }
        ReleaseRow row = current.get();
        List<ReleaseItem> items = repository.findItemsByReleaseIds(List.of(row.id()))
                .getOrDefault(row.id(), Collections.emptyList());
        return Optional.of(toDto(row, items));
    }

    public Optional<ReleaseDto> findLatestRelease() {
        Optional<ReleaseDto> current = findCurrentRelease();
        if (current.isPresent()) {
            return current;
        }
        Optional<ReleaseDto> shown = findShownRelease();
        if (shown.isPresent()) {
            return shown;
        }
        List<ReleaseDto> all = listPublishedReleases();
        return all.isEmpty() ? Optional.empty() : Optional.of(all.get(0));
    }

    public Map<String, Object> checkVersion(String currentVersion) {
        String current = String.valueOf(currentVersion == null ? "" : currentVersion).trim();
        Optional<ReleaseDto> latestOpt = findLatestRelease();
        if (latestOpt.isEmpty()) {
            throw new IllegalStateException("暂无已发布的版本信息");
        }
        ReleaseDto latest = latestOpt.get();
        ParsedVersion parsedCurrent = parseVersion(current);
        boolean hasUpdate = parsedCurrent == null
                ? !latest.versionName().equalsIgnoreCase(current)
                : compareVersions(latest.versionName(), current) > 0;
        // 1.2.8b 客户端只解析三段版本号，会把四段版本 1.2.8.1b 误判为更旧并删除已下载更新包；
        // 对该旧版本返回兼容版本别名，保证自动更新流程可以正常进入安装。
        String responseVersion = latest.versionName();
        if (isLegacy128BClient(current) && compareVersions(latest.versionName(), current) > 0) {
            responseVersion = "v1.2.8b.1";
        }
        Map<String, Object> result = new java.util.LinkedHashMap<>();
        result.put("ok", true);
        result.put("currentVersion", current);
        result.put("latestVersion", responseVersion);
        result.put("version", responseVersion);
        result.put("versionTitle", latest.versionTitle());
        result.put("releaseDate", latest.releaseDate());
        result.put("date", latest.releaseDate());
        result.put("status", latest.status());
        result.put("hasUpdate", hasUpdate);
        result.put("summary", latest.summary());
        result.put("versionDetails", latest.versionDetails());
        result.put("downloadUrl", latest.downloadUrl());
        result.put("downloadFileName", latest.downloadFileName());
        result.put("fileSize", latest.fileSize());
        result.put("sha256", latest.sha256());
        result.put("items", latest.items());
        return result;
    }

    public Optional<ReleaseDto> findShownRelease() {
        String showVersion = configRepository.findValue("show_version")
                .map(String::trim)
                .orElse("");
        if (!showVersion.isEmpty()) {
            Optional<ReleaseDto> configured = findByVersionName(showVersion);
            if (configured.isPresent()) {
                return configured;
            }
        }
        return findCurrentRelease();
    }

    public Optional<ReleaseDto> findByVersionName(String versionName) {
        String normalized = String.valueOf(versionName == null ? "" : versionName).trim();
        if (normalized.isEmpty()) {
            return Optional.empty();
        }
        Optional<ReleaseRow> row = repository.findPublishedByVersionName(normalized);
        if (row.isEmpty()) {
            String alternative = normalized.startsWith("v") || normalized.startsWith("V")
                    ? normalized.substring(1)
                    : "v" + normalized;
            row = repository.findPublishedByVersionName(alternative);
        }
        if (row.isEmpty()) {
            return Optional.empty();
        }
        ReleaseRow found = row.get();
        List<ReleaseItem> items = repository.findItemsByReleaseIds(List.of(found.id()))
                .getOrDefault(found.id(), Collections.emptyList());
        return Optional.of(toDto(found, items));
    }

    private static int compareReleaseRows(ReleaseRow left, ReleaseRow right) {
        int dateResult = right.releaseDate().compareTo(left.releaseDate());
        if (dateResult != 0) {
            return dateResult;
        }
        int versionResult = compareVersions(right.versionName(), left.versionName());
        if (versionResult != 0) {
            return versionResult;
        }
        return Long.compare(right.id(), left.id());
    }

    private static int compareVersions(String left, String right) {
        ParsedVersion a = parseVersion(left);
        ParsedVersion b = parseVersion(right);
        if (a == null || b == null) {
            return String.valueOf(left).compareTo(String.valueOf(right));
        }
        int length = Math.max(a.parts.size(), b.parts.size());
        for (int i = 0; i < length; i += 1) {
            int leftPart = i < a.parts.size() ? a.parts.get(i) : 0;
            int rightPart = i < b.parts.size() ? b.parts.get(i) : 0;
            int result = Integer.compare(leftPart, rightPart);
            if (result != 0) {
                return result;
            }
        }
        // 正式版（无后缀）优先于测试版后缀
        if (a.suffix.isEmpty() && !b.suffix.isEmpty()) {
            return 1;
        }
        if (!a.suffix.isEmpty() && b.suffix.isEmpty()) {
            return -1;
        }
        return a.suffix.compareToIgnoreCase(b.suffix);
    }

    private static ParsedVersion parseVersion(String version) {
        if (version == null) {
            return null;
        }
        Matcher matcher = VERSION_PATTERN.matcher(version.trim());
        if (!matcher.matches()) {
            return null;
        }
        List<Integer> parts = new ArrayList<>();
        for (String value : matcher.group(1).split("\\.")) {
            parts.add(value.isEmpty() ? 0 : Integer.parseInt(value));
        }
        return new ParsedVersion(parts, matcher.group(2) == null ? "" : matcher.group(2));
    }

    private record ParsedVersion(List<Integer> parts, String suffix) {
    }

    private ReleaseDto toDto(ReleaseRow row, List<ReleaseItem> items) {
        return new ReleaseDto(
                row.id(),
                row.versionName(),
                row.versionName(),
                row.versionTitle(),
                row.releaseDate(),
                row.releaseDate(),
                row.status(),
                row.current(),
                row.summary(),
                row.versionDetails(),
                row.downloadUrl(),
                row.downloadFileName(),
                row.fileSize(),
                row.sha256(),
                row.updatedAt(),
                items
        );
    }
}
