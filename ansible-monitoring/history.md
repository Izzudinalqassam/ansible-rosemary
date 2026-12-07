# History

## 2026-12-07 15:00 — Tambah auto-generated Mermaid & HTML topology report di verify_monitoring
- **Status:** done
- **Diubah:** `roles/verify_monitoring/templates/{report-monitoring.md.j2,report-monitoring.html.j2}` (baru), `roles/verify_monitoring/tasks/main.yml`, `SYSTEM_MAP.md`, `README.md` — setiap selesai `deploy-monitoring.yml` atau `verify-monitoring.yml`, otomatis tulis diagram topologi Mermaid (`reports/report-monitoring-<ts>.md`) dan laporan visual HTML offline (`reports/report-monitoring-<ts>.html`) selain CSV.
- **Blocker:** none
- **Last State / Next Step:** Semua 5 playbook lulus `--syntax-check`, simulasi render template Mermaid & HTML untuk 5 server (termasuk jalur target `DOWN` & standalone fallback) dan 10 server campuran tervalidasi bersih. Siap dipakai ke server target.

## 2026-12-07 14:38 — Upgrade ke arsitektur Hub-and-Spoke dinamis ([monitoring_hub] + [monitoring_targets])
- **Status:** done
- **Diubah:** `inventory/{hosts.ini,group_vars/all.yml}.example`, `roles/preflight/`, `roles/monitoring_exporters/` (baru), `roles/monitoring_hub/` (baru, menggantikan `monitoring_stack`), `roles/verify_monitoring/`, `playbooks/{deploy-monitoring,deploy-exporters,sync-targets,verify-monitoring,remove-monitoring}.yml`, `SYSTEM_MAP.md`, `README.md` — pisahkan Hub (Grafana + Prometheus + Blackbox) dan Exporters per server target, gunakan `file_sd_configs` (`targets/*.json`) + `services` & custom port per-host + filter `$node` di Grafana untuk skala 1, 5, hingga 20+ server.
- **Blocker:** none
- **Last State / Next Step:** Seluruh 5 playbook lulus `--syntax-check` & `--list-tasks`, simulasi render 5 server terpisah & 10 server campuran lulus validasi YAML/JSON, dan file inventory lokal tetap ter-ignore Git. Siap diisi IP/credential di `inventory/` lalu dijalankan ke server target.

## 2026-12-07 14:25 — Inisialisasi project ansible-monitoring (Grafana + Prometheus + Exporters)
- **Status:** done
- **Diubah:** `ansible.cfg`, `.gitignore`, `SYSTEM_MAP.md`, `README.md`, `inventory/group_vars/all.yml.example`, `inventory/hosts.ini.example`, `playbooks/{deploy,verify,remove}-monitoring.yml`, `roles/preflight/tasks/main.yml`, `roles/monitoring_stack/{tasks/main.yml,templates/*}`, `roles/verify_monitoring/tasks/main.yml` — bangun stack monitoring lengkap untuk PostgreSQL/TimescaleDB, VisionAIre v4, Fremis-N, Lenz Dashboard, host, & NVIDIA GPU dengan port monitoring dan port target container customizable per-host.
- **Blocker:** none
- **Last State / Next Step:** Semua 3 playbook lulus `--syntax-check` & `--list-tasks`, seluruh 7 template lulus render + validasi YAML/JSON pada 2 profil (GPU custom ports `5435`/`4004`/`13001`/`19091` dan Mini PC CPU-only), dan file inventory lokal ter-ignore Git. Siap diisi credential/IP di `inventory/group_vars/all.yml` & `inventory/hosts.ini`, lalu canary deploy ke 1 server.
