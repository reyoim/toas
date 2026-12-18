package cn.toas.site.controller;

import cn.toas.site.model.TechFeatureDto;
import cn.toas.site.service.SiteTechService;
import java.util.List;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/site")
public class SiteTechController {

    private final SiteTechService service;

    public SiteTechController(SiteTechService service) {
        this.service = service;
    }

    @GetMapping("/tech")
    public List<TechFeatureDto> listTechFeatures() {
        return service.listPublishedFeatures();
    }
}
