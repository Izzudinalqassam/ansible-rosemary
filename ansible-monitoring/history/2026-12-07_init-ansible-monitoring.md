---
date: 2026-12-07
project: ansible-monitoring
tags: [devlog, ansible, grafana, prometheus, docker, monitoring]
status: done
---
# Inisialisasi Project ansible-monitoring

## Tujuan
Membangun playbook Ansible modular untuk deploy, verifikasi, dan teardown stack monitoring Grafana + Prometheus + Exporters (cAdvisor, Node, Blackbox, Postgres, NVIDIA GPU) dengan port monitoring dan port container target yang sepenuhnya customizable per host.

## Perubahan
- `ansible.cfg` & `.gitignore`: konfigurasi parallel/logging/retry serta ignore `inventory/group_vars/all.yml`, `inventory/hosts.ini`, `logs/`, `reports/`, `retry/`.
- `inventory/*.example`: template konfigurasi default aman dari bentrok port `v4` (`grafana_port: 13000`, `prometheus_port: 19090`) dan contoh override per host (`postgres_port=5435`, `v4_port=4004`, `fremisn_enabled=false`).
- `roles/preflight/tasks/main.yml`: cek Docker daemon, deteksi `docker compose` vs `docker-compose`, set `monitoring_root` (`/data/monitoring` atau `/opt/monitoring`), deteksi GPU via sysfs + `nvidia-smi`, dan pre-flight cek konflik port host (`ss -tlnp`).
- `roles/monitoring_stack/`: render `.env` (`mode: 0600`, `no_log: true`), `docker-compose.yml`, `prometheus.yml`, `blackbox.yml`, Grafana provisioning + dashboard `visionaire-overview.json`, validasi `promtool`, `up -d` (aman untuk v1.29.2), dan zero-downtime `/-/reload`.
- `roles/verify_monitoring/tasks/main.yml` & `playbooks/{deploy,verify,remove}-monitoring.yml`: health check Grafana/Prometheus/targets, CSV fleet report, batch rollout (`serial: 5`), dan teardown aman.

## Command penting
```bash
ansible-playbook playbooks/deploy-monitoring.yml --syntax-check
ansible-playbook playbooks/verify-monitoring.yml --syntax-check
ansible-playbook playbooks/remove-monitoring.yml --syntax-check
```

## Verifikasi
- `--syntax-check` dan `--list-tasks` lulus untuk `deploy-monitoring.yml`, `verify-monitoring.yml`, dan `remove-monitoring.yml`.
- Render Jinja2 untuk 7 template lulus `yaml.safe_load()` / `json.loads()` pada profil GPU custom ports (`postgres_port=5435`, `v4_port=4004`, `grafana_port=13001`, `prometheus_port=19091`) dan profil Mini PC CPU-only.
- `git check-ignore -v` memastikan `inventory/group_vars/all.yml` dan `inventory/hosts.ini` ter-ignore.
- `git diff --check` bersih (`GIT_DIFF_CHECK_CLEAN`).

## Rollback
- Jalankan `ansible-playbook playbooks/remove-monitoring.yml -e "remove_monitoring_data=true"` untuk menghentikan dan menghapus stack monitoring di server target.

## Catatan / TODO
- Isi credential asli (`grafana_admin_password`, `postgres_password`, `ansible_ssh_pass`/`ansible_become_pass`) di `inventory/group_vars/all.yml` (disarankan pakai `ansible-vault`) dan IP target di `inventory/hosts.ini`, lalu jalankan canary deploy ke 1 server.

---

# Upgrade: Arsitektur Hub-and-Spoke Dinamis (`[monitoring_hub]` + `[monitoring_targets]`)

## Tujuan
Mendukung pemisahan Grafana/Prometheus di server yang load-nya sepi (`[monitoring_hub]`), layanan container terpisah di berbagai server (`[monitoring_targets]`), serta penambahan dinamis untuk 5, 10, hingga 20+ server.

## Perubahan
- `inventory/hosts.ini.example` & `group_vars/all.yml.example`: pisahkan `[monitoring_hub]` dan `[monitoring_targets]`, tambah `services`, `node_label`, `monitoring_exporter_bind_ip: "0.0.0.0"`, dan `blackbox_exporter_bind_ip: "127.0.0.1"`.
- `roles/preflight/tasks/main.yml`: parsing `services` per host (`host_has_postgres`, `host_has_v4`, `host_has_fremisn`, `host_has_lenz`), `effective_node_label`, `target_scrape_ip`, dan port conflict check sesuai `preflight_mode` (`exporters` / `hub` / `all`).
- `roles/monitoring_exporters/`: stack exporter ringan untuk `[monitoring_targets]` (`node-exporter`, `cadvisor`, opsional `postgres-exporter`, opsional `nvidia-gpu-exporter`).
- `roles/monitoring_hub/`: Grafana + Prometheus + Blackbox dengan `file_sd_configs` (`targets/{node,cadvisor,postgres,nvidia_gpu,fremisn_metrics,probes_tcp,probes_http}.json`), `tasks/render_targets.yml`, dan dashboard `VisionAIre Fleet Overview` dengan variabel `$node`.
- `playbooks/`: tambah `deploy-exporters.yml` dan `sync-targets.yml`; update `deploy-monitoring.yml`, `verify-monitoring.yml`, dan `remove-monitoring.yml`.
- `roles/verify_monitoring/tasks/main.yml`: laporkan target DOWN berformat `node:job` di output & CSV.

## Command penting
```bash
ansible-playbook playbooks/deploy-monitoring.yml
ansible-playbook playbooks/deploy-exporters.yml --limit <new_host>
ansible-playbook playbooks/sync-targets.yml
```

## Verifikasi
- `--syntax-check` dan `--list-tasks` lulus untuk 5 playbook (`deploy-monitoring.yml`, `deploy-exporters.yml`, `sync-targets.yml`, `verify-monitoring.yml`, `remove-monitoring.yml`).
- Simulasi Jinja2 untuk skenario 5 server terpisah (srv1 `v4:4044`, srv2 `fremisn:4005`, srv3 `hub`, srv4 `lenz:4003`, srv5 `postgres:5435`) dan 10 server campuran seluruhnya menghasilkan YAML & JSON valid dengan target dan port yang tepat.
- `git check-ignore` & `git diff --check` bersih.

---

# Tambahan: Auto-Generated Mermaid & HTML Topology Report

## Tujuan
Menghasilkan laporan diagram topologi otomatis (`Markdown + Mermaid` dan `HTML` interaktif offline) setiap selesai menjalankan `deploy-monitoring.yml` atau `verify-monitoring.yml`.

## Perubahan
- `roles/verify_monitoring/templates/report-monitoring.md.j2`: generate diagram Mermaid `flowchart LR` (Hub -> Targets -> Services + warna status `UP`/`DOWN`) dan tabel Hub, Targets, serta Target `DOWN`.
- `roles/verify_monitoring/templates/report-monitoring.html.j2`: generate laporan visual HTML offline self-contained dengan filter (`All / UP / DOWN / GPU`), search IP/port/node, kartu topology Hub & Targets, tombol Grafana/Prometheus, dan tabel scrape targets.
- `roles/verify_monitoring/tasks/main.yml`: render kedua template bersamaan dengan CSV ke `reports/`, serta tampilkan path ketiganya di `Ringkasan fleet monitoring`.
- `SYSTEM_MAP.md` & `README.md`: dokumentasikan ketiga format report di `reports/`.

## Command penting
```bash
ansible-playbook playbooks/deploy-monitoring.yml
ansible-playbook playbooks/verify-monitoring.yml
```

## Verifikasi
- `--syntax-check` lulus untuk seluruh 5 playbook.
- Simulasi render `report-monitoring.md.j2` dan `report-monitoring.html.j2` pada 5 server terpisah (termasuk target `DOWN` & standalone `verify-monitoring.yml` fallback) dan 10 server campuran tervalidasi bersih.
- `git diff --check` bersih.
