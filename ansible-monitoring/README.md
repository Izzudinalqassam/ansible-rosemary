# ansible-monitoring

Playbook Ansible untuk deploy, verifikasi, dan mengelola stack monitoring **Grafana + Prometheus + Exporters** bagi container layanan VisionAIre (`timescaledb`/PostgreSQL, `v4`, `fremisn`, `lenz-dashboard`) serta host/GPU di 1 hingga 100+ server.

## Fitur Utama
- **Semua port bisa dikustomisasi** (global di `inventory/group_vars/all.yml` atau per-host di `inventory/hosts.ini`) — baik port service monitoring (`grafana_port`, `prometheus_port`, exporter ports) maupun port container target (`postgres_port=5435`, `v4_port=4004`, `fremisn_port`, `lenz_port`).
- **Bebas konflik port `v4` (`3000`/`9090`)**: default Grafana di `13000` dan Prometheus di `19090`, plus **pre-flight port check** sebelum deploy.
- **Auto-detect GPU NVIDIA**: otomatis menyalakan `nvidia-gpu-exporter` di server GPU dan skip otomatis di Mini PC / Intel NUC (`CPU-only`).
- **Auto-provisioned Grafana**: datasource Prometheus + dashboard `VisionAIre Services Overview` (availability, probe latency, CPU/RAM/network per container, PostgreSQL metrics, host & GPU metrics) langsung siap pakai tanpa klik manual.
- **Zero-downtime config reload** & **batch rollout** (`serial: 5`, `max_fail_percentage: 30`) + CSV fleet report di `reports/`.

---

## Port Default & Variabel Kustomisasi

### 1. Port Service Monitoring
| Komponen | Variabel | Port Default | Keterangan |
|---|---|---|---|
| Grafana UI | `grafana_port` | `13000` | Aman dari port `3000` milik `v4` |
| Prometheus UI/API | `prometheus_port` | `19090` | Aman dari port `9090` milik `v4` |
| cAdvisor | `cadvisor_port` | `18080` | Bind default `127.0.0.1` |
| Node Exporter | `node_exporter_port` | `19100` | Bind default `127.0.0.1` |
| Blackbox Exporter | `blackbox_exporter_port` | `19115` | Bind default `127.0.0.1` |
| Postgres Exporter | `postgres_exporter_port` | `19187` | Bind default `127.0.0.1` |
| NVIDIA GPU Exporter | `nvidia_gpu_exporter_port` | `19400` | Aktif otomatis di node GPU |

*(Set `monitoring_expose_exporters: false` jika tidak ingin mengekspos port exporter ke host sama sekali, atau `monitoring_exporter_bind_ip: "0.0.0.0"` jika ingin diakses dari server lain.)*

### 2. Port & Nama Target Container VisionAIre
| Service | Variabel Enable | Variabel Container | Variabel Port (Default) |
|---|---|---|---|
| PostgreSQL / TimescaleDB | `postgres_enabled` (`true`) | `postgres_container_name` (`timescaledb`) | `postgres_port` (`5432`) |
| VisionAIre v4 | `v4_enabled` (`true`) | `v4_container_name` (`v4`) | `v4_port` (`4044`) |
| Fremis-N | `fremisn_enabled` (`true`) | `fremisn_container_name` (`fremisn`) | `fremisn_port` (`4005`) |
| Lenz Dashboard | `lenz_enabled` (`true`) | `lenz_container_name` (`lenz-dashboard`) | `lenz_port` (`4003`) |

---

## Quickstart

### 1. Siapkan `inventory/group_vars/all.yml` & `inventory/hosts.ini`
Salin dari `*.example` (file asli sudah otomatis di-ignore Git) lalu sesuaikan credential & port:

```ini
# inventory/hosts.ini
[monitoring_servers]
# Server standar (pakai semua default)
192.168.100.1

# Server dengan custom port postgres=5435, v4=4004, & port monitoring custom
192.168.100.2 postgres_port=5435 v4_port=4004 grafana_port=13001 prometheus_port=19091

# Mini PC / Intel NUC (tanpa fremisn, GPU exporter otomatis skip)
192.168.100.3 fremisn_enabled=false
```

> ⚠️ Pastikan `grafana_admin_password` dan `postgres_password` di `inventory/group_vars/all.yml` sudah diganti dari placeholder `CHANGE_ME_*` (disarankan enkripsi memakai `ansible-vault`).

### 2. Deploy Monitoring Stack
```bash
cd /home/rosemary/ansible-alqa/ansible-monitoring

# Canary 1 server dulu
ansible-playbook playbooks/deploy-monitoring.yml --limit 192.168.100.1

# Semua server (default batch 5 server per gelombang)
ansible-playbook playbooks/deploy-monitoring.yml

# Custom ukuran batch (mis. 10 server per gelombang)
ansible-playbook playbooks/deploy-monitoring.yml -e "deploy_batch_size=10"

# Ulangi khusus host yang gagal
ansible-playbook playbooks/deploy-monitoring.yml --limit @retry/deploy-monitoring.retry
```

### 3. Verifikasi & Audit Fleet
```bash
ansible-playbook playbooks/verify-monitoring.yml
```
Hasil lengkap per host tersimpan di `reports/verify-monitoring-<timestamp>.csv`.

### 4. Hentikan / Hapus Stack Monitoring
```bash
# Stop & hapus container saja (data Grafana/Prometheus tetap aman)
ansible-playbook playbooks/remove-monitoring.yml

# Hapus permanen beserta folder data & konfigurasi
ansible-playbook playbooks/remove-monitoring.yml -e "remove_monitoring_data=true"
```
