CREATE TABLE IF NOT EXISTS site_release (
    id BIGINT NOT NULL AUTO_INCREMENT COMMENT '主键',
    version_name VARCHAR(64) NOT NULL COMMENT '版本名称，例如 v1.0.9',
    version_title VARCHAR(128) NOT NULL COMMENT '版本标题',
    release_date DATE NOT NULL COMMENT '发布日期',
    status VARCHAR(64) NOT NULL DEFAULT '正式版' COMMENT '版本状态，例如 BETA测试版',
    summary VARCHAR(500) DEFAULT NULL COMMENT '版本简介',
    version_details LONGTEXT COMMENT '版本详细信息',
    download_url VARCHAR(512) NOT NULL DEFAULT '' COMMENT '版本下载地址',
    download_file_name VARCHAR(255) NOT NULL DEFAULT '' COMMENT '安装包文件名',
    file_size VARCHAR(64) NOT NULL DEFAULT '' COMMENT '安装包大小描述',
    sha256 CHAR(64) NOT NULL DEFAULT '' COMMENT '安装包 SHA256 校验值',
    is_current TINYINT(1) NOT NULL DEFAULT 0 COMMENT '是否为当前最新版本',
    is_published TINYINT(1) NOT NULL DEFAULT 1 COMMENT '是否在官网展示',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
    PRIMARY KEY (id),
    UNIQUE KEY uk_site_release_version_name (version_name),
    KEY idx_site_release_current (is_current, is_published, release_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='官网站点版本信息';

CREATE TABLE IF NOT EXISTS site_config (
    config_key VARCHAR(100) NOT NULL COMMENT '配置键，例如 show_version',
    config_value VARCHAR(500) NOT NULL DEFAULT '' COMMENT '配置值',
    description VARCHAR(255) NOT NULL DEFAULT '' COMMENT '配置说明',
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
    PRIMARY KEY (config_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='官网前端显示配置';

CREATE TABLE IF NOT EXISTS site_release_item (
    id BIGINT NOT NULL AUTO_INCREMENT COMMENT '主键',
    release_id BIGINT NOT NULL COMMENT '所属版本 ID',
    item_type VARCHAR(16) NOT NULL DEFAULT 'feat' COMMENT '条目类型：feat/fix/improve',
    content TEXT NOT NULL COMMENT '更新内容',
    sort_order INT NOT NULL DEFAULT 0 COMMENT '排序',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
    PRIMARY KEY (id),
    KEY idx_site_release_item_release (release_id, sort_order),
    CONSTRAINT fk_site_release_item_release FOREIGN KEY (release_id) REFERENCES site_release (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='版本更新明细';
