package cn.toas.site.repository;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.format.DateTimeFormatter;
import java.util.List;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Repository;

@Repository
public class SiteTechRepository {

    private static final DateTimeFormatter TIME_FORMATTER = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss");

    private static final String TECH_COLUMNS = """
            SELECT id, feature_key, feature_name, tagline, description, tech_stack, flow_steps,
                   implementation_details, sort_order, updated_at
            FROM site_feature_tech
            WHERE is_published = 1
            ORDER BY sort_order, id
            """;

    private final JdbcTemplate jdbcTemplate;

    public SiteTechRepository(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    public List<TechFeatureRow> findPublishedFeatures() {
        return jdbcTemplate.query(TECH_COLUMNS, new TechFeatureRowMapper());
    }

    public record TechFeatureRow(
            Long id,
            String featureKey,
            String featureName,
            String tagline,
            String description,
            String techStack,
            String flowSteps,
            String implementationDetails,
            int sortOrder,
            String updatedAt
    ) {
    }

    private static final class TechFeatureRowMapper implements RowMapper<TechFeatureRow> {
        @Override
        public TechFeatureRow mapRow(ResultSet rs, int rowNum) throws SQLException {
            Timestamp updatedAt = rs.getTimestamp("updated_at");
            return new TechFeatureRow(
                    rs.getLong("id"),
                    rs.getString("feature_key"),
                    rs.getString("feature_name"),
                    rs.getString("tagline"),
                    rs.getString("description"),
                    rs.getString("tech_stack"),
                    rs.getString("flow_steps"),
                    rs.getString("implementation_details"),
                    rs.getInt("sort_order"),
                    updatedAt == null ? "" : updatedAt.toLocalDateTime().format(TIME_FORMATTER)
            );
        }
    }
}
