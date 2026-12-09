---
date: 2026-12-09
project: ansible-node-healthcheck
tags: [devlog, ansible, visionaire, healthcheck, auto-restart]
status: done
---
# Inisialisasi ansible-node-healthcheck

## Tujuan
Menggantikan pengecekan manual `check-analytic.sh` dari V4 Master (`10.200.168.54:4004/streams/<id>`) menjadi playbook Ansible yang mengecek seluruh 26 node VisionAIre, me-restart hanya service `docker-compose` node yang mati di 13 analytic server, memverifikasi ulang pemulihan, dan menampilkan tabel terminal yang rapi.

## Perubahan
- `ansible.cfg`, `.gitignore`, `logs/.gitkeep`, `reports/.gitkeep` — setup `stdout_callback = community.general.yaml`, ignore credential & output runtime.
- `inventory/hosts.ini` & `inventory/group_vars/all.yml` (+ `.example`) — pemetaan 14 server (`1` `v4_master` + `13` `analytic_nodes`) dan `node_map` untuk 26 node VisionAIre (`***` untuk credential).
- `roles/check_master_streams/` — healthcheck paralel via Python `urllib` (bypass proxy, retry, tangkap `HTTPError` & timeout), render `check_table.j2`, dan registrasi dynamic group `restart_targets`.
- `roles/restart_down_nodes/` — restart `docker-compose down` + `up -d` hanya untuk node `DOWN` dengan auto-resolve `v4-node-N` / `v4-node-0N` dan deteksi `docker-compose` vs `docker compose`.
- `roles/verify_restarted_nodes/` — polling pemulihan pasca-restart, render `summary_table.j2`, simpan laporan ke `reports/`.
- `playbooks/{check_and_restart,check_nodes,ping_all}.yml`, `SYSTEM_MAP.md`, `README.md`.

## Command penting
```bash
cd /home/rosemary/ansible-alqa/ansible-node-healthcheck
ansible-playbook --syntax-check playbooks/check_and_restart.yml playbooks/check_nodes.yml playbooks/ping_all.yml
ansible-playbook playbooks/ping_all.yml
ansible-playbook playbooks/check_nodes.yml
ansible-playbook playbooks/check_and_restart.yml
```

## Verifikasi
- `--syntax-check` lulus untuk ketiga playbook (`check_and_restart.yml`, `check_nodes.yml`, `ping_all.yml`).
- `ansible-inventory --graph` memetakan `v4_master` (1 host) dan `analytic_nodes` (13 hosts).
- Simulasi lokal end-to-end (mock HTTP server + mock `docker-compose`) memverifikasi skenario All-OK, Selective Restart & Recovery, Dry-Run, Still-Down (`fail_if_still_down=true`), dan Read-Only Check.

## Rollback
Hapus folder `ansible-node-healthcheck/` jika tidak digunakan; tidak ada perubahan ke playbook lain di `ansible-alqa/`.

## Catatan / TODO
- [[ansible-alqa]]
- Uji koneksi awal ke 14 server produksi menggunakan `ansible-playbook playbooks/ping_all.yml`.
