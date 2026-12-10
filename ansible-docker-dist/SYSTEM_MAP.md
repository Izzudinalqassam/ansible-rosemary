# SYSTEM_MAP.md

## Deskripsi Umum
Repository ini berisi playbook Ansible untuk mendistribusikan Docker image ke dua lokasi berbeda:
- **Server Cikeas (14 server)** — `server01` sebagai source (`pull` & `save`) dan `server02..14` sebagai target distribusi dari `server01`
- **Server Bali/Polda Bali (19 node / 15 IP unik)** — laptop tidak bisa akses langsung, semua operasi Bali di-delegate ke `server01` Cikeas sebagai perantara

## Arsitektur Koneksi
```
Laptop ──SSH──▶ Server Cikeas (server01..server14, 10.200.168.x)
Laptop ──SSH──▶ server01 ──SCP/SSH──▶ server02..server14 (Cikeas, /data/docker_images)
Laptop ──SSH──▶ server01 ──SCP/SSH──▶ Server Bali (10.18.200.x, /tmp; dedup shared IP)
               (delegate_to: server01)
```

## Struktur Direktori & Komponen Utama

- [ansible.cfg](file:///home/rosemary/ansible-alqa/ansible-docker-dist/ansible.cfg)
  - Konfigurasi global: inventory path, `roles_path`, `remote_user`, `transfer_method=scp`, dan `ControlMaster=auto` (`ControlPersist=60s`).

- [inventory/](file:///home/rosemary/ansible-alqa/ansible-docker-dist/inventory/)
  - [hosts.ini](file:///home/rosemary/ansible-alqa/ansible-docker-dist/inventory/hosts.ini): Daftar semua server (gitignored)
    - `[source_server]`: `server01` (pull, save, & jump/push host)
    - `[cikeas_servers]`: `server01`–`server14`
    - `[bali_servers]`: `bali01`–`bali19` (pasangan `bali11/12`, `bali13/14`, `bali15/16`, `bali18/19` berbagi IP)
    - `[target_servers:children]`: parent group = `cikeas_servers` + `bali_servers`
  - [group_vars/all.yml](file:///home/rosemary/ansible-alqa/ansible-docker-dist/inventory/group_vars/all.yml): Single source of truth untuk variabel non-secret (`docker_image`, auto-derived `image_tar_filename`, `image_save_dir`, `cikeas_dest_dir`, `bali_dest_dir`, `cleanup_tar`, `force_pull`, `force_save`, `registry_url`, `registry_user`, `registry_password` via env `DOCKER_REGISTRY_PASSWORD`, `ssh_common_opts`, `save_report`, `report_base_dir`, `fail_on_error`, `ping_fail_on_error`).
  - [group_vars/cikeas_servers.yml](file:///home/rosemary/ansible-alqa/ansible-docker-dist/inventory/group_vars/cikeas_servers.yml): Credential Cikeas (gitignored)
  - [group_vars/bali_servers.yml](file:///home/rosemary/ansible-alqa/ansible-docker-dist/inventory/group_vars/bali_servers.yml): Credential Bali dipakai `server01` via `SSHPASS` env (gitignored)
  - [group_vars/source_server.yml.example](file:///home/rosemary/ansible-alqa/ansible-docker-dist/inventory/group_vars/source_server.yml.example) & [hosts.ini.example](file:///home/rosemary/ansible-alqa/ansible-docker-dist/inventory/hosts.ini.example): Template tanpa credential asli.
  - [bali_ssh.cfg](file:///home/rosemary/ansible-alqa/ansible-docker-dist/inventory/bali_ssh.cfg) & [establish_jump.sh](file:///home/rosemary/ansible-alqa/ansible-docker-dist/inventory/establish_jump.sh): Legacy manual jump config/script (tidak dipakai playbook).

- [playbooks/](file:///home/rosemary/ansible-alqa/ansible-docker-dist/playbooks/)
  - [docker_distribute.yml](file:///home/rosemary/ansible-alqa/ansible-docker-dist/playbooks/docker_distribute.yml): Playbook utama (Cikeas + Bali via `server01`)
    - Phase 1 (`tags: phase1,pull`): Pull image di `server01`
    - Phase 2 (`tags: phase2,save`): Save image ke `.tar.gz` secara atomik di `server01`
    - Phase 3a (`tags: phase3a,phase3,cikeas,distribute`): `server01` push `.tar.gz` ke `cikeas_servers:!source_server` ke `/data/docker_images` (`cikeas_serial` default `2`)
    - Phase 3b (`tags: phase3b,phase3,bali,distribute`): `server01` push `.tar.gz` ke `bali_servers` ke `/tmp` dengan dedup shared-IP, cek disk & ukuran, transfer `.tmp` + `mv` atomik (`bali_serial` default `1`)
    - Phase 4a (`tags: phase4a,phase4,cikeas,load`): `docker load` & verifikasi + cleanup di `cikeas_servers:!source_server` (`cikeas_serial` default `2`)
    - Phase 4b (`tags: phase4b,phase4,bali,load`): `server01` SSH ke `bali_servers` (dedup shared-IP), `docker load`, verifikasi `docker image inspect`, & cleanup (`bali_serial` default `1`)
  - [bali_distribute.yml](file:///home/rosemary/ansible-alqa/ansible-docker-dist/playbooks/bali_distribute.yml): Distribusi SCP khusus ke Bali (`server01` → `bali_servers`, `bali_serial` default `1`)
    - Phase 1 (`tags: phase1,check`): Cek file `.tar.gz` tersedia & tidak kosong di `server01`
    - Phase 2 (`tags: phase2,scp,bali`): Dedup shared-IP, cek ukuran & free disk, transfer `.tmp` + `mv` atomik + verifikasi ukuran
  - [docker_pull.yml](file:///home/rosemary/ansible-alqa/ansible-docker-dist/playbooks/docker_pull.yml): Login registry (via env `DOCKER_REGISTRY_PASSWORD` atau `group_vars/source_server.yml`) & pull image di `server01` (`tags: pull`)
  - [ping_all.yml](file:///home/rosemary/ansible-alqa/ansible-docker-dist/playbooks/ping_all.yml): Test koneksi semua server (`tags: ping_cikeas,cikeas` dan `tags: ping_bali,bali` dengan dedup shared-IP)

- [tasks/](file:///home/rosemary/ansible-alqa/ansible-docker-dist/tasks/)
  - [record_failure.yml](file:///home/rosemary/ansible-alqa/ansible-docker-dist/tasks/record_failure.yml): Mengklasifikasikan error SSH/`sshpass`/disk/sudo/docker dari `rescue` block ke `report_results` (dengan menyaring noise OpenSSH).
  - [write_report.yml](file:///home/rosemary/ansible-alqa/ansible-docker-dist/tasks/write_report.yml): Render tabel dari `templates/`, cetak ke terminal, dan simpan ke partisi harian `reports/YYYY-MM-DD/<prefix>-YYYYMMDD-HHMMSS.txt`.

- [templates/](file:///home/rosemary/ansible-alqa/ansible-docker-dist/templates/)
  - `ping_report.txt.j2`, `bali_distribute_report.txt.j2`, `docker_distribute_report.txt.j2`, `docker_pull_report.txt.j2`: Template tabel report lengkap dengan ringkasan total & `DETAIL KEGAGALAN`.

- [reports/](file:///home/rosemary/ansible-alqa/ansible-docker-dist/reports/)
  - Output runtime berpartisi harian `reports/YYYY-MM-DD/` (gitignored kecuali `.gitkeep`).

- [roles/](file:///home/rosemary/ansible-alqa/ansible-docker-dist/roles/)
  - `01_pull_image`: Cek Docker, opsional `docker login --password-stdin`, `docker pull` async, & verifikasi image di `source_server`
  - `02_save_image`: Cek disk space, `docker save | gzip` dengan `set -euo pipefail` ke `.tmp` + `chmod 0644` + `mv` atomik di `source_server`
  - `03_distribute_image`: Preflight source tar & `sshpass`, cek free disk target, SCP via `SSHPASS` env ke `.tmp`, `mv` atomik, & verifikasi ukuran byte di Cikeas
  - `04_load_image`: Validasi `.tar.gz`, `docker load` async, verifikasi `docker image inspect`, & opsional cleanup `.tar.gz`/`.tmp` di Cikeas

## Flow Utama
```
docker pull [image] di server01
  → docker save | gzip (pipefail + .tmp atomik) → /tmp/docker_images/<image>.tar.gz
  → [Cikeas] server01 SCP .tmp → server02..14:/data/docker_images/ → mv atomik + verifikasi ukuran → docker load → cleanup
  → [Bali]   server01 SCP .tmp → bali01..19 (dedup shared IP):/tmp/ → mv atomik + verifikasi ukuran → docker load → verifikasi → cleanup
```

## Perubahan Signifikan Terakhir (2026-12-10)
- Audit & hardening menyeluruh: sentralisasi vars di `inventory/group_vars/all.yml`, hapus hardcoded GitLab PAT & password SSH dari tracked files, perluas `.gitignore` untuk semua `group_vars/*.yml` credential.
- Perbaikan correctness & integritas data: hilangkan substring bug `'EXISTS' in 'NOT_EXISTS'` / `'LOADED' in 'NOT_LOADED'`, aktifkan `pipefail` + transfer `.tmp` atomik + verifikasi ukuran byte + cek disk space sebelum save/SCP, dedup shared-IP Bali (`bali11/12`, `13/14`, `15/16`, `18/19`), dan kecualikan `server01` dari Phase 3a/4a.
- Daily-partitioned reporting (`reports/YYYY-MM-DD/<prefix>-YYYYMMDD-HHMMSS.txt`): seluruh playbook menangkap `UNREACHABLE` dan `FAILED` via `ignore_unreachable: true` + `block`/`rescue`, mengklasifikasikan alasan gagal ke tabel & seksi `DETAIL KEGAGALAN` tanpa membocorkan credential.
