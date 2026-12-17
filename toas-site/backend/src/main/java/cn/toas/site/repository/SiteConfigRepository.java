package cn.toas.site.repository;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Optional;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
public class SiteConfigRepository {

    private final JdbcTemplate jdbcTemplate;

    public SiteConfigRepository(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    public Map<String, String> findAll() {
        Map<String, String> result = new LinkedHashMap<>();
        jdbcTemplate.query(
                "SELECT config_key, config_value FROM site_config ORDER BY config_key",
                rs -> {
                    result.put(rs.getString("config_key"), rs.getString("config_value"));
                }
        );
        return result;
    }

    public Optional<String> findValue(String key) {
        String sql = "SELECT config_value FROM site_config WHERE config_key = ? LIMIT 1";
        return jdbcTemplate.query(sql, (rs, rowNum) -> rs.getString("config_value"), key)
                .stream()
                .findFirst();
    }
}
