# ansible-monitoring

Playbook Ansible **Hub-and-Spoke dinamis** untuk deploy, verifikasi, dan mengelola stack monitoring **Grafana + Prometheus + Exporters** bagi container layanan VisionAIre (`timescaledb`/PostgreSQL, `v4`, `fremisn`, `lenz-dashboard`), host, dan GPU NVIDIA di 1, 5, 10, hingga 20+ server.

## Arsitektur Hub-and-Spoke
- **`[monitoring_hub]`** (pilih 1 server yang beban/load-nya sepi): menjalankan **Grafana + Prometheus + Blackbox Exporter** (`{{ monitoring_root }}/hub`).
- **`[monitoring_targets]`** (1, 5, 10, 20+ server): hanya menjalankan **exporter ringan** (`node-exporter`, `cadvisor`, plus `postgres-exporter` jika ada `postgres` dan `nvidia-gpu-exporter` otomatis jika ada GPU) di `{{ monitoring_root }}/exporters`.
- **Target Discovery Dinamis (`file_sd_configs`):** Prometheus membaca `/etc/prometheus/targets/*.json`. Tambah/ubah server baru cukup edit `hosts.ini` lalu jalankan `deploy-exporters.yml` + `sync-targets.yml` — Prometheus mendeteksi target baru dalam 30 detik **tanpa restart Grafana/Prometheus**.
- **Dashboard Multi-Node:** Grafana menyediakan dropdown filter **`Node`** (`All` atau per-server).

---

## Port Default & Variabel Kustomisasi

### 1. Port Service Monitoring
| Komponen | Variabel | Port Default | Jalan di |
|---|---|---|---|
| Grafana UI | `grafana_port` | `13000` | Hub |
| Prometheus UI/API | `prometheus_port` | `19090` | Hub |
| Blackbox Exporter | `blackbox_exporter_port` | `19115` | Hub |
| cAdvisor | `cadvisor_port` | `18080` | Targets |
| Node Exporter | `node_exporter_port` | `19100` | Targets |
| Postgres Exporter | `postgres_exporter_port` | `19187` | Targets (`services` berisi `postgres`) |
| NVIDIA GPU Exporter | `nvidia_gpu_exporter_port` | `19400` | Targets (auto-detect GPU) |

### 2. Target Service & Port Per-Server (`hosts.ini`)
Setiap host di `[monitoring_targets]` mendukung:
- `node_label`: nama server di Grafana (default `inventory_hostname`).
- `services`: daftar service di host tersebut (`postgres`, `v4`, `fremisn`, `lenz`, atau `none`), default `"postgres,v4,fremisn,lenz"`.
- Custom port per host: `postgres_port`, `v4_port`, `fremisn_port`, `lenz_port`, `cadvisor_port`, `node_exporter_port`, `postgres_exporter_port`, `nvidia_gpu_exporter_port`.

---

## Contoh `inventory/hosts.ini`

### Skenario A: 5 Server Service Terpisah (Grafana di Server 3 yang Sepi)
```ini
[monitoring_hub]
10.0.0.3 grafana_port=13000 prometheus_port=19090

[monitoring_targets]
10.0.0.1 node_label=srv1-v4      services=v4       v4_port=4044
10.0.0.2 node_label=srv2-fremisn services=fremisn  fremisn_port=4005
10.0.0.3 node_label=srv3-hub     services=none
10.0.0.4 node_label=srv4-lenz    services=lenz     lenz_port=4003
10.0.0.5 node_label=srv5-db      services=postgres postgres_port=5435
```

### Skenario B: 10–20 Server Campuran
```ini
[monitoring_hub]
10.0.1.10 grafana_port=13000 prometheus_port=19090

[monitoring_targets]
10.0.1.1 node_label=v4-01       services=v4       v4_port=4044
10.0.1.2 node_label=v4-02       services=v4       v4_port=4004
10.0.1.3 node_label=fremisn-01  services=fremisn  fremisn_port=4005
10.0.1.4 node_label=db-01       services=postgres postgres_port=5432
10.0.1.5 node_label=db-02       services=postgres postgres_port=5435
10.0.1.6 node_label=lenz-01     services=lenz     lenz_port=4003
# ... dst sampai 10 / 20+ server
```

### Skenario C: 1 Server All-in-One
```ini
[monitoring_hub]
192.168.100.1

[monitoring_targets]
192.168.100.1 node_label=node-01 services=postgres,v4,fremisn,lenz
```

> ⚠️ Pastikan firewall pada server target mengizinkan Hub (`[monitoring_hub]`) mengakses port exporter (`18080`, `19100`, `19187`, `19400`) serta port service (`4044`, `4005`, `4003`).

---

## Cara Menjalankan

```bash
cd /home/rosemary/ansible-alqa/ansible-monitoring

# 1. Deploy penuh (Exporters di seluruh Targets -> Hub + Verifikasi)
ansible-playbook playbooks/deploy-monitoring.yml

# Custom ukuran batch saat deploy 10-20 server (default 5 per gelombang)
ansible-playbook playbooks/deploy-monitoring.yml -e "deploy_batch_size=10"

# 2. Tambah server baru di hosts.ini tanpa ganggu Hub:
ansible-playbook playbooks/deploy-exporters.yml --limit 10.0.1.11
ansible-playbook playbooks/sync-targets.yml

# 3. Verifikasi kesehatan Hub & semua scrape targets + generate 3 report
ansible-playbook playbooks/verify-monitoring.yml

# 4. Hapus stack (data tetap aman kecuali -e remove_monitoring_data=true)
ansible-playbook playbooks/remove-monitoring.yml
```

---

## Report Diagram Otomatis (`reports/`)
Setiap selesai menjalankan `deploy-monitoring.yml` atau `verify-monitoring.yml`, otomatis dihasilkan **3 file report** di folder `reports/`:
- **`verify-monitoring-<timestamp>.csv`** — ringkasan tabular per Hub (`status`, `grafana_url`, `prometheus_url`, `targets_up`, `targets_down`, `down_details`).
- **`report-monitoring-<timestamp>.md`** — diagram topologi **Mermaid (`flowchart LR`)** + tabel Hub, Target, dan target `DOWN` (enak dibuka di VS Code/Antigravity, Obsidian, atau GitHub).
- **`report-monitoring-<timestamp>.html`** — laporan visual interaktif offline (buka langsung di browser; dilengkapi filter `All / UP / DOWN / GPU`, search node/IP/port, dan tombol buka Grafana & Prometheus).
