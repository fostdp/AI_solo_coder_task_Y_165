# 心脏瓣膜流固耦合模拟系统 - 工程化部署手册

## 项目架构

```
┌─────────────────────────────────────────────────────────────────┐
│                         Kubernetes Cluster                       │
│  ┌─────────────┐   ┌─────────────┐   ┌──────────────────────┐  │
│  │   Frontend  │───│   Backend   │───│   InfluxDB (TSDB)   │  │
│  │  (Nginx)    │   │  (Node.js)  │   │   (流场时序数据)    │  │
│  │  2-10 Pods  │   │  2-10 Pods │   │      1 Pod         │  │
│  └──────┬──────┘   └──────┬──────┘   └──────────┬───────────┘  │
│         │                 │                       │              │
│  ┌──────▼──────┐   ┌──────▼──────┐   ┌──────────▼───────────┐  │
│  │    HPA      │   │    HPA      │   │   Persistent Volume   │  │
│  │ (AutoScale) │   │ (AutoScale) │   │      200GB           │  │
│  └─────────────┘   └─────────────┘   └──────────────────────┘  │
│                                          ┌──────────────────┐  │
│  ┌─────────────┐   ┌─────────────┐     │   CronJob (Backup)│  │
│  │    Redis    │   │    PVC      │     │   每6小时自动备份  │  │
│  │   (Cache)   │   │  (Data/Logs)│     │   S3/本地存储     │  │
│  │   1 Pod     │   │  150GB      │     └──────────────────┘  │
│  └─────────────┘   └─────────────┘                           │
└─────────────────────────────────────────────────────────────────┘
                              │
                       ┌──────▼──────┐
                       │  Ingress    │
                       │ (Nginx/TLS) │
                       └─────────────┘
                              │
                       ┌──────▼──────┐
                       │    Users     │
                       └─────────────┘
```

## 快速开始

### 1. Docker Compose 本地开发

```bash
# 启动所有服务
docker-compose up -d

# 访问前端: http://localhost:8080
# 访问后端API: http://localhost:3000
# InfluxDB UI: http://localhost:8086

# 查看日志
docker-compose logs -f backend

# 停止服务
docker-compose down
```

### 2. Kubernetes 部署

#### 使用 Helm Chart 一键部署

```bash
# 添加仓库（如已发布）
helm repo add heart-valve https://charts.heart-valve.example.com

# 安装
helm install heart-valve ./deploy/helm \
  --namespace heart-valve \
  --create-namespace \
  --set ingress.hosts[0].host=your-domain.com \
  --set secrets.values.influxdbToken=your-secret-token \
  --set secrets.values.jwtSecret=your-jwt-secret

# 查看部署状态
kubectl get pods -n heart-valve
kubectl get hpa -n heart-valve
```

#### 手动部署

```bash
# 创建命名空间
kubectl apply -f k8s/namespace.yaml

# 创建配置和密钥
kubectl apply -f k8s/secrets-config.yaml

# 创建存储卷
kubectl apply -f k8s/pvc.yaml

# 部署中间件
kubectl apply -f k8s/redis.yaml
kubectl apply -f k8s/influxdb.yaml

# 部署后端
kubectl apply -f k8s/backend-deployment.yaml
kubectl apply -f k8s/backend-service.yaml
kubectl apply -f k8s/backend-hpa.yaml

# 部署前端
kubectl apply -f k8s/frontend.yaml

# 部署备份任务
kubectl apply -f k8s/backup-rbac.yaml

# 配置Ingress
kubectl apply -f k8s/ingress.yaml
```

## 系统组件

### 后端服务 (Node.js)
- **框架**: Express.js
- **数据库**: SQLite (可扩展为PostgreSQL)
- **时序数据库**: InfluxDB 2.7 (流场数据存储)
- **缓存**: Redis 7
- **特性**:
  - 自动弹性伸缩 (HPA)
  - 速率限制
  - 请求日志
  - Prometheus指标
  - 健康检查
  - 优雅关闭

### 前端服务 (Three.js/WebGL)
- **框架**: 原生JavaScript + Three.js
- **3D渲染**: WebGL 2.0
- **特性**:
  - 2D/3D视图切换
  - 心脏解剖模型渲染
  - 血流粒子动画
  - 瓣膜运动模拟

### 数据持久化

#### InfluxDB 时序数据库
- **用途**: 存储流场时序数据、血流动力学指标
- **数据保留**: 自动配置
- **索引**: 按simulationId、timestamp索引

#### SQLite/PostgreSQL
- **用途**: 存储模拟元数据、用户数据
- **备份**: 每6小时自动备份
- **存储**: 支持S3兼容存储

### 监控与可观测性

#### Prometheus 指标
```
# HTTP请求指标
heart_valve_http_requests_total
heart_valve_http_request_duration_seconds

# 业务指标
heart_valve_active_simulations
heart_valve_snapshots_stored_total
heart_valve_influxdb_write_errors_total
heart_valve_backup_duration_seconds
```

#### 健康检查端点
- `/health`: 服务健康状态
- `/ready`: 服务就绪状态
- `/metrics`: Prometheus指标

## 弹性伸缩策略

### 水平自动伸缩 (HPA)
- **最小副本**: 2
- **最大副本**: 10
- **扩缩容触发**:
  - CPU使用率 > 70%
  - 内存使用率 > 80%
- **扩容策略**: 每分钟最多扩容50%或2个Pod
- **缩容策略**: 每2分钟最多缩容20%或1个Pod

### 资源限制
```yaml
后端:
  requests:
    cpu: 500m
    memory: 512Mi
  limits:
    cpu: 2000m
    memory: 2Gi

前端:
  requests:
    cpu: 100m
    memory: 256Mi
  limits:
    cpu: 500m
    memory: 512Mi
```

## 备份与恢复

### 自动备份
- **调度**: 每6小时执行一次
- **保留**: 30天
- **内容**:
  - 数据库完整备份
  - InfluxDB数据快照
- **存储**: 本地PVC + S3（可选）

### 手动备份
```bash
# 触发即时备份
curl -X POST http://your-domain/api/backup

# 查看备份列表
curl http://your-domain/api/backups

# 恢复备份
curl -X POST http://your-domain/api/backups/{backup-name}/restore
```

## 安全配置

### TLS/SSL
- 自动证书管理 (cert-manager + Let's Encrypt)
- 强制HTTPS重定向
- HSTS头

### 访问控制
- 速率限制: 1000请求/分钟/IP
- CORS配置
- JWT认证（可扩展）

### 容器安全
- 非root用户运行
- 只读根文件系统
- 禁止特权升级
-  capabilities限制

## 性能优化

### 缓存策略
- Redis缓存模拟数据（TTL: 300秒）
- 静态资源CDN/浏览器缓存（1年）
- API响应压缩（gzip）

### 数据库优化
- InfluxDB时序数据自动降采样
- SQLite WAL模式
- 连接池管理

## 故障排查

### 常用命令
```bash
# 查看Pod状态
kubectl get pods -n heart-valve -o wide

# 查看日志
kubectl logs -f deployment/heart-valve-simulation-backend -n heart-valve

# 查看HPA状态
kubectl get hpa -n heart-valve -w

# 查看事件
kubectl get events -n heart-valve --sort-by='.lastTimestamp'

# 进入容器
kubectl exec -it <pod-name> -n heart-valve -- sh
```

### 常见问题

**Q: 后端Pod不断重启？**
A: 检查资源限制是否足够，查看日志中的错误信息
```bash
kubectl describe pod <pod-name> -n heart-valve
```

**Q: InfluxDB连接失败？**
A: 确认服务名称和端口，检查网络策略
```bash
kubectl get svc -n heart-valve | grep influxdb
```

**Q: 3D渲染卡顿？**
A: 检查浏览器WebGL支持，降低粒子数量
```javascript
// 在WebGLRenderer3D.js中调整
this.particleCount = 2000; // 从5000减少
```

## 生产环境清单

- [ ] 配置域名和DNS
- [ ] 配置cert-manager和证书
- [ ] 设置私有镜像仓库
- [ ] 配置CI/CD流水线
- [ ] 设置监控告警（Prometheus + Alertmanager）
- [ ] 配置日志收集（ELK/Loki）
- [ ] 设置灾难恢复计划
- [ ] 进行安全审计
- [ ] 配置备份监控
- [ ] 准备回滚方案

## 扩展阅读

- [Kubernetes HPA文档](https://kubernetes.io/docs/tasks/run-application/horizontal-pod-autoscale/)
- [InfluxDB 2.x文档](https://docs.influxdata.com/influxdb/v2/)
- [Three.js文档](https://threejs.org/docs/)
- [Helm文档](https://helm.sh/docs/)
