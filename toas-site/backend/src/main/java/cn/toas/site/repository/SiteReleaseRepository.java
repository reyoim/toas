package cn.toas.site.repository;

import cn.toas.site.model.ReleaseItem;
import java.sql.Date;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Repository;

@Repository
public class SiteReleaseRepository {

    private static final DateTimeFormatter TIME_FORMATTER = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss");

    private static final String RELEASE_COLUMNS = """
            SELECT id, version_name, version_title, release_date, status, summary, version_details,
                   download_url, download_file_name, file_size, sha256, is_current, updated_at
            FROM site_release
            """;

    private final JdbcTemplate jdbcTemplate;

    public SiteReleaseRepository(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    public List<ReleaseRow> findPublishedReleases() {
        String sql = RELEASE_COLUMNS
                + " WHERE is_published = 1 ORDER BY is_current DESC, release_date DESC, id DESC";
        return jdbcTemplate.query(sql, new ReleaseRowMapper());
    }

    public Optional<ReleaseRow> findCurrentRelease() {
        String sql = RELEASE_COLUMNS
                + " WHERE is_published = 1 AND is_current = 1 ORDER BY release_date DESC, id DESC LIMIT 1";
        return jdbcTemplate.query(sql, new ReleaseRowMapper()).stream().findFirst();
    }

    public Optional<ReleaseRow> findPublishedByVersionName(String versionName) {
        String sql = RELEASE_COLUMNS + " WHERE is_published = 1 AND version_name = ? LIMIT 1";
        return jdbcTemplate.query(sql, new ReleaseRowMapper(), versionName).stream().findFirst();
    }

    public Map<Long, List<ReleaseItem>> findItemsByReleaseIds(Collection<Long> releaseIds) {
        if (releaseIds == null || releaseIds.isEmpty()) {
            return Collections.emptyMap();
        }
        String placeholders = String.join(",", Collections.nCopies(releaseIds.size(), "?"));
        String sql = "SELECT release_id, item_type, content FROM site_release_item"
                + " WHERE release_id IN (" + placeholders + ") ORDER BY release_id, sort_order, id";
        Map<Long, List<ReleaseItem>> result = new HashMap<>();
        jdbcTemplate.query(sql, rs -> {
            long releaseId = rs.getLong("release_id");
            result.computeIfAbsent(releaseId, key -> new ArrayList<>())
                    .add(new ReleaseItem(rs.getString("item_type"), rs.getString("content")));
        }, releaseIds.toArray());
        return result;
    }

    public record ReleaseRow(
            Long id,
            String versionName,
            String versionTitle,
            String releaseDate,
            String status,
            String summary,
            String versionDetails,
            String downloadUrl,
            String downloadFileName,
            String fileSize,
            String sha256,
            boolean current,
            String updatedAt
    ) {
    }

    private static final class ReleaseRowMapper implements RowMapper<ReleaseRow> {
        @Override
        public ReleaseRow mapRow(ResultSet rs, int rowNum) throws SQLException {
            Date releaseDate = rs.getDate("release_date");
            Timestamp updatedAt = rs.getTimestamp("updated_at");
            return new ReleaseRow(
                    rs.getLong("id"),
                    rs.getString("version_name"),
                    rs.getString("version_title"),
                    releaseDate == null ? "" : releaseDate.toLocalDate().toString(),
                    rs.getString("status"),
                    rs.getString("summary"),
                    rs.getString("version_details"),
                    rs.getString("download_url"),
                    rs.getString("download_file_name"),
                    rs.getString("file_size"),
                    rs.getString("sha256"),
                    rs.getBoolean("is_current"),
                    updatedAt == null ? "" : updatedAt.toLocalDateTime().format(TIME_FORMATTER)
            );
        }
    }
}
