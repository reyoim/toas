package cn.toas.site.model;

import java.util.List;

public record ReleaseDto(
        Long id,
        String version,
        String versionName,
        String versionTitle,
        String releaseDate,
        String date,
        String status,
        boolean current,
        String summary,
        String versionDetails,
        String downloadUrl,
        String downloadFileName,
        String fileSize,
        String sha256,
        String updatedAt,
        List<ReleaseItem> items
) {
}
