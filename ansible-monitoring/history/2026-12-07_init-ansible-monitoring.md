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
