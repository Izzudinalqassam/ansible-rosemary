# SYSTEM_MAP.md

## Tujuan
Project Ansible untuk deploy, verifikasi, dan menghapus stack monitoring **Grafana + Prometheus + Exporters** untuk layanan container VisionAIre (`timescaledb`/PostgreSQL, `v4`, `fremisn`, `lenz-dashboard`), dengan dukungan kustomisasi port global maupun per-host serta auto-detect GPU NVIDIA.

## Entry Points
- `playbooks/deploy-monitoring.yml`: deploy bertahap (`serial`, default 5 server) → `preflight` → `monitoring_stack` → `verify_monitoring`.
- `playbooks/verify-monitoring.yml`: verifikasi kesehatan Grafana, Prometheus, dan scrape targets → tulis CSV fleet report.
- `playbooks/remove-monitoring.yml`: hentikan stack monitoring (`compose down`, opsional hapus data dengan `-e "remove_monitoring_data=true"`).

## Alur Eksekusi
`ansible.cfg` + `inventory/hosts.ini` + `inventory/group_vars/all.yml`
→ `roles/preflight` (cek Docker, Compose v1/v2, `/data`, GPU sysfs/`nvidia-smi`, konflik port host)
→ `roles/monitoring_stack` (render `.env`, `docker-compose.yml`, `prometheus.yml`, `blackbox.yml`, Grafana provisioning & `visionaire-overview.json`, validasi `promtool`, `up -d` / reload)
→ `roles/verify_monitoring` (cek Grafana `/api/health`, Prometheus `/-/healthy` + `/api/v1/targets`, tulis `reports/verify-monitoring-<ts>.csv`)

## Direktori Penting
- `inventory/`: `hosts.ini` & `group_vars/all.yml` (gitignored), beserta `*.example`.
- `roles/preflight/tasks/main.yml`: deteksi Docker/Compose/GPU dan validasi port.
- `roles/monitoring_stack/`: `tasks/main.yml` dan 7 template Jinja2 di `templates/`.
- `roles/verify_monitoring/tasks/main.yml`: health check & ringkasan fleet CSV.
- `logs/`, `reports/`, `retry/`: runtime output (gitignored).
