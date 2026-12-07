# History

## 2026-12-07 14:25 — Inisialisasi project ansible-monitoring (Grafana + Prometheus + Exporters)
- **Status:** done
- **Diubah:** `ansible.cfg`, `.gitignore`, `SYSTEM_MAP.md`, `README.md`, `inventory/group_vars/all.yml.example`, `inventory/hosts.ini.example`, `playbooks/{deploy,verify,remove}-monitoring.yml`, `roles/preflight/tasks/main.yml`, `roles/monitoring_stack/{tasks/main.yml,templates/*}`, `roles/verify_monitoring/tasks/main.yml` — bangun stack monitoring lengkap untuk PostgreSQL/TimescaleDB, VisionAIre v4, Fremis-N, Lenz Dashboard, host, & NVIDIA GPU dengan port monitoring dan port target container customizable per-host.
- **Blocker:** none
- **Last State / Next Step:** Semua 3 playbook lulus `--syntax-check` & `--list-tasks`, seluruh 7 template lulus render + validasi YAML/JSON pada 2 profil (GPU custom ports `5435`/`4004`/`13001`/`19091` dan Mini PC CPU-only), dan file inventory lokal ter-ignore Git. Siap diisi credential/IP di `inventory/group_vars/all.yml` & `inventory/hosts.ini`, lalu canary deploy ke 1 server.
