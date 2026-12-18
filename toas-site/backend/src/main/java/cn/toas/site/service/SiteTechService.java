package cn.toas.site.service;

import cn.toas.site.model.TechFeatureDto;
import cn.toas.site.model.TechStep;
import cn.toas.site.repository.SiteTechRepository;
import cn.toas.site.repository.SiteTechRepository.TechFeatureRow;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.ArrayList;
import java.util.List;
import org.springframework.stereotype.Service;

@Service
public class SiteTechService {

    private static final TypeReference<List<String>> STRING_LIST = new TypeReference<>() {
    };
    private static final TypeReference<List<TechStep>> STEP_LIST = new TypeReference<>() {
    };

    private final SiteTechRepository repository;
    private final ObjectMapper objectMapper;

    public SiteTechService(SiteTechRepository repository, ObjectMapper objectMapper) {
        this.repository = repository;
        this.objectMapper = objectMapper;
    }

    public List<TechFeatureDto> listPublishedFeatures() {
        return repository.findPublishedFeatures().stream()
                .map(this::toDto)
                .toList();
    }

    private TechFeatureDto toDto(TechFeatureRow row) {
        return new TechFeatureDto(
                row.id(),
                safeText(row.featureKey()),
                safeText(row.featureName()),
                safeText(row.tagline()),
                safeText(row.description()),
                parseTechStack(row.techStack()),
                parseFlowSteps(row.flowSteps()),
                safeText(row.implementationDetails()),
                row.sortOrder(),
                safeText(row.updatedAt())
        );
    }

    private List<String> parseTechStack(String raw) {
        String text = safeText(raw);
        if (text.isEmpty()) return List.of();
        try {
            List<String> parsed = objectMapper.readValue(text, STRING_LIST);
            return parsed == null ? List.of() : parsed.stream()
                    .map(this::safeText)
                    .filter(item -> !item.isEmpty())
                    .toList();
        } catch (Exception ignored) {
            List<String> fallback = new ArrayList<>();
            for (String item : text.split("[\\r\\n|]+")) {
                String value = safeText(item);
                if (!value.isEmpty()) fallback.add(value);
            }
            return fallback;
        }
    }

    private List<TechStep> parseFlowSteps(String raw) {
        String text = safeText(raw);
        if (text.isEmpty()) return List.of();
        try {
            List<TechStep> parsed = objectMapper.readValue(text, STEP_LIST);
            if (parsed == null) return List.of();
            return parsed.stream()
                    .filter(step -> step != null && (!safeText(step.title()).isEmpty() || !safeText(step.description()).isEmpty()))
                    .map(step -> new TechStep(safeText(step.title()), safeText(step.description())))
                    .toList();
        } catch (Exception ignored) {
            List<TechStep> fallback = new ArrayList<>();
            for (String line : text.split("\\r?\\n")) {
                String trimmed = safeText(line);
                if (trimmed.isEmpty()) continue;
                String[] parts = trimmed.split("\\|", 2);
                fallback.add(new TechStep(safeText(parts[0]), parts.length > 1 ? safeText(parts[1]) : ""));
            }
            return fallback;
        }
    }

    private String safeText(String value) {
        return String.valueOf(value == null ? "" : value).trim();
    }
}
