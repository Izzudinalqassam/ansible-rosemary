# SYSTEM_MAP.md

## Tujuan
Project Ansible untuk deploy, sinkronisasi dinamis, verifikasi, dan teardown stack monitoring **Hub-and-Spoke** (**Grafana + Prometheus + Blackbox** di Hub terpusat; **Node Exporter + cAdvisor + Postgres Exporter + NVIDIA GPU Exporter** ringan di setiap Target) untuk memantau layanan VisionAIre (`timescaledb`/PostgreSQL, `v4`, `fremisn`, `lenz-dashboard`), host, dan GPU di 1 hingga 20+ server.

## Entry Points
- `playbooks/deploy-monitoring.yml`:
  1. `[monitoring_targets]` (batch `serial: 5`) → `preflight` (`exporters`) → `monitoring_exporters`
  2. `[monitoring_hub]` → `preflight` (`hub`) → `monitoring_hub` → `verify_monitoring`
- `playbooks/deploy-exporters.yml`: deploy/update exporter saja di `[monitoring_targets]`.
- `playbooks/sync-targets.yml`: kumpulkan fakta `[monitoring_targets]` → render ulang `targets/*.json` di `[monitoring_hub]` (Prometheus auto-refresh 30s, tanpa restart).
- `playbooks/verify-monitoring.yml`: verifikasi Grafana `/api/health`, Prometheus `/-/healthy`, & `/api/v1/targets` → tulis CSV, diagram Markdown+Mermaid, dan report HTML.
- `playbooks/remove-monitoring.yml`: stop/hapus stack Hub & Exporters (`remove_monitoring_data=true` untuk hapus data permanen).

## Alur Dinamis (`file_sd_configs`)
`inventory/hosts.ini` (`[monitoring_hub]` & `[monitoring_targets]` dengan `node_label`, `services`, custom port)
→ `roles/preflight` (parse `services`, deteksi GPU & port host)
→ `roles/monitoring_exporters` (`{{ monitoring_root }}/exporters` di tiap target)
→ `roles/monitoring_hub/tasks/render_targets.yml` (generate `targets/{node,cadvisor,postgres,nvidia_gpu,fremisn_metrics,probes_tcp,probes_http}.json` di Hub)
→ Prometheus auto-reload 30s → Grafana dashboard `VisionAIre Fleet Overview` (filter `$node`).

## Direktori Penting
- `inventory/`: `hosts.ini` & `group_vars/all.yml` (gitignored), beserta `*.example`.
- `roles/preflight/`: validasi Docker/Compose, GPU sysfs, parsing `services`, cek port per mode.
- `roles/monitoring_exporters/`: stack exporter ringan untuk `[monitoring_targets]`.
- `roles/monitoring_hub/`: Hub (Grafana + Prometheus + Blackbox) + 7 template `targets/*.json.j2` + dashboard multi-node.
- `roles/verify_monitoring/`: health check & 3 report otomatis di `reports/` (`verify-monitoring-*.csv`, `report-monitoring-*.md`, `report-monitoring-*.html`).
