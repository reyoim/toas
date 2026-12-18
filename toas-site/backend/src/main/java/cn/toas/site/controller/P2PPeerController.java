package cn.toas.site.controller;

import jakarta.servlet.http.HttpServletRequest;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/p2p")
public class P2PPeerController {

    private static final long PEER_TTL_MS = 45000L;
    private static final int MAX_LAN_IPS = 8;
    private static final Map<String, Peer> PEERS = new LinkedHashMap<>();

    private record Peer(
            String id,
            String name,
            String version,
            String platform,
            int port,
            List<String> lanIps,
            String wanIp,
            long lastSeen
    ) {
    }

    @PostMapping("/announce")
    public Map<String, Object> announce(@RequestBody Map<String, Object> body, HttpServletRequest request) {
        String id = clean(body.get("id"), 100);
        if (id.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "缺少设备 ID");
        }
        int port = parsePort(body.get("port"));
        if (port <= 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "缺少有效的远程服务端口");
        }
        String name = clean(body.get("name"), 80);
        if (name.isEmpty()) {
            name = "ToAS设备";
        }
        String version = clean(body.get("version"), 40);
        String platform = clean(body.get("platform"), 40);
        List<String> lanIps = parseLanIps(body.get("lanIps"));
        String wanIp = resolveClientIp(request);
        Peer self = new Peer(id, name, version, platform, port, lanIps, wanIp, System.currentTimeMillis());

        List<Peer> matches = new ArrayList<>();
        synchronized (PEERS) {
            long now = System.currentTimeMillis();
            PEERS.values().removeIf((peer) -> now - peer.lastSeen() > PEER_TTL_MS);
            PEERS.put(id, self);
            for (Peer peer : PEERS.values()) {
                if (!peer.id().equals(id) && !wanIp.isEmpty() && wanIp.equals(peer.wanIp())) {
                    matches.add(peer);
                }
            }
        }

        List<Map<String, Object>> list = new ArrayList<>();
        for (Peer peer : matches) {
            Map<String, Object> item = new LinkedHashMap<>();
            item.put("id", peer.id());
            item.put("name", peer.name());
            item.put("version", peer.version());
            item.put("platform", peer.platform());
            item.put("port", peer.port());
            item.put("lanIps", peer.lanIps());
            list.add(item);
        }
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("ok", true);
        result.put("wanIp", wanIp);
        result.put("peers", list);
        return result;
    }

    private static String clean(Object value, int maxLength) {
        if (value == null) {
            return "";
        }
        String text = String.valueOf(value).replaceAll("[\\u0000-\\u001f\\u007f]", "").trim();
        if (text.length() > maxLength) {
            text = text.substring(0, maxLength);
        }
        return text;
    }

    private static int parsePort(Object value) {
        if (value == null) {
            return 0;
        }
        try {
            int port = value instanceof Number number ? number.intValue() : Integer.parseInt(String.valueOf(value).trim());
            return port >= 1 && port <= 65535 ? port : 0;
        } catch (NumberFormatException error) {
            return 0;
        }
    }

    private static List<String> parseLanIps(Object value) {
        List<String> result = new ArrayList<>();
        if (!(value instanceof List<?> list)) {
            return result;
        }
        for (Object item : list) {
            if (result.size() >= MAX_LAN_IPS) {
                break;
            }
            String ip = clean(item, 64);
            if (!ip.isEmpty() && ip.matches("^[0-9a-fA-F:.]+$") && !result.contains(ip)) {
                result.add(ip);
            }
        }
        return result;
    }

    private static String resolveClientIp(HttpServletRequest request) {
        String ip = clean(request.getHeader("X-Real-IP"), 80);
        if (ip.isEmpty()) {
            String forwarded = clean(request.getHeader("X-Forwarded-For"), 200);
            if (!forwarded.isEmpty()) {
                int comma = forwarded.indexOf(',');
                ip = (comma >= 0 ? forwarded.substring(0, comma) : forwarded).trim();
            }
        }
        if (ip.isEmpty()) {
            ip = clean(request.getRemoteAddr(), 80);
        }
        if (ip.startsWith("::ffff:")) {
            ip = ip.substring(7);
        }
        if ("0:0:0:0:0:0:0:1".equals(ip) || "::1".equals(ip)) {
            ip = "127.0.0.1";
        }
        return ip;
    }
}
