package cn.toas.site.model;

import java.util.List;

public record TechFeatureDto(
        Long id,
        String featureKey,
        String featureName,
        String tagline,
        String description,
        List<String> techStack,
        List<TechStep> flowSteps,
        String implementationDetails,
        int sortOrder,
        String updatedAt
) {
}
