# SYSTEM_MAP.md

## Tujuan
Project Ansible untuk mengecek status endpoint seluruh node VisionAIre (`node 1` s/d `node 26`) langsung dari server **V4 Master** (`10.200.168.54:4004/streams/<id>`), me-restart **hanya** service `docker-compose` node yang `DOWN` di server analytic terkait (tanpa mengganggu node sehat di server yang sama), lalu memverifikasi ulang pemulihan dari Master dengan output tabel terminal yang rapi.

## Entry Points
- `playbooks/check_and_restart.yml`: alur utama 3 fase:
  1. **PHASE 1 (`v4_master`)** → `roles/check_master_streams` → cek `http://10.200.168.54:4004/streams/<id>` paralel (dengan retry & bypass proxy), cetak tabel status terurut `node 1`–`26`, dan daftarkan host yang punya node `DOWN` ke dynamic group `restart_targets`.
  2. **PHASE 2 (`restart_targets`, `serial: 3`)** → `roles/restart_down_nodes` → jalankan restart selektif **hanya** pada folder compose milik node yang `DOWN` dengan metode `restart_method` (`down_up` default atau `restart`).
  3. **PHASE 3 (`v4_master`)** → `roles/verify_restarted_nodes` → tunggu startup, poll ulang endpoint node yang sempat `DOWN`, cetak tabel ringkasan `BEFORE → ACTION → AFTER → RESULT`, dan simpan log laporan ke partisi harian `reports/YYYY-MM-DD/`.
- `playbooks/check_nodes.yml`: cek status seluruh node dari Master saja (read-only, pengganti `check-analytic.sh`).
- `playbooks/ping_all.yml`: cek konektivitas SSH 14 server (1 Master + 13 Analytic) dengan tabel status.

## Alur Data & Pemetaan 14 Server
- `inventory/hosts.ini` (gitignored; template di `inventory/hosts.ini.example`):
  - `[v4_master]`: `master01` (`10.200.168.54` — Load Balance)
  - `[analytic_nodes]`: `analytic01`–`analytic13`, masing-masing membawa `node_map` (`"<node_id>:<compose_dir>,..."`) untuk 26 node (`node 1`–`node 26`).
- `inventory/group_vars/all.yml` (gitignored; template di `inventory/group_vars/all.yml.example`):
  - Credential SSH/sudo (`***`), `compose_base_dir` (`/data/compose`), port & path API Master (`4004`, `/streams`), `restart_method` (`down_up` | `restart`), timeout/retry, dan parameter polling verifikasi.

## Direktori Penting
- `ansible.cfg`: `stdout_callback = community.general.yaml`, `display_skipped_hosts = False`, log ke `logs/ansible.log`.
- `roles/check_master_streams/`: build `node_registry`, parallel HTTP healthcheck, render `templates/check_table.j2`, `add_host` ke `restart_targets`.
- `roles/restart_down_nodes/`: resolve direktori compose (`node_map` + fallback `v4-node-N` / `v4-node-0N`), deteksi `docker-compose` vs `docker compose`, restart selektif node `DOWN` (`down_up` atau `restart`).
- `roles/verify_restarted_nodes/`: polling pemulihan, render `templates/summary_table.j2`, simpan report ke partisi harian `reports/YYYY-MM-DD/`.
- `reports/` & `logs/`: output runtime (partisi `reports/YYYY-MM-DD/{check,healthcheck}_YYYY-MM-DD_HH-MM-SS.txt` dibuat otomatis saat selesai eksekusi; gitignored, hanya `.gitkeep` yang di-commit).
