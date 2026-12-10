---
date: 2026-12-10
project: ansible-docker-dist
tags: [devlog, ansible, docker, security]
status: done
---
# Audit dan Hardening ansible-docker-dist

## Tujuan
Memastikan playbook dan role distribusi Docker image di `ansible-docker-dist` bebas bug logika, aman terhadap transfer korup/partial, bebas race condition shared-IP Bali, dan bersih dari credential hardcoded.

## Perubahan
- `inventory/group_vars/all.yml` & `inventory/group_vars/source_server.yml.example`: Sentralisasi default variabel (`docker_image`, auto-derived `image_tar_filename`, `cikeas_dest_dir: /data/docker_images`, `bali_dest_dir: /tmp`, `cleanup_tar: true`, `registry_password` via env `DOCKER_REGISTRY_PASSWORD`, `ssh_common_opts`).
- `.gitignore`, `inventory/bali_ssh.cfg`, `inventory/establish_jump.sh`, `readme.md`, `playbooks/docker_pull.yml`: Menghapus GitLab PAT (`***`) dan password SSH hardcoded (`***`) dari tracked files serta memperluas `.gitignore` ke `inventory/group_vars/*.yml` non-example.
- `ansible.cfg`: Menambahkan `ControlMaster=auto`, `ControlPersist=60s`, dan `ServerAliveInterval` pada `[ssh_connection]`.
- `roles/01_pull_image/tasks/main.yml`: Menggunakan `argv:`, optional `docker login --password-stdin` via `stdin:` + `no_log: true`, `async: 3600`, dan `force_pull`.
- `roles/02_save_image/tasks/main.yml`: Menambah cek disk space, `set -euo pipefail` + write ke `.tmp` + `chmod 0644` + `mv -f` atomik, serta memindah `fail` sebelum `debug` ukuran file.
- `roles/03_distribute_image/tasks/main.yml`: Menghapus hardcoded IP `10.200.168.41` (pakai `groups['source_server'][0]`), preflight `stat` & `sshpass` di source server, cek free disk target, transfer via `SSHPASS` env (`no_log: true`) ke `.tmp`, `mv -f` atomik, dan verifikasi kesamaan ukuran byte.
- `roles/04_load_image/tasks/main.yml`: Validasi file `.tar.gz` ada dan tidak kosong sebelum `docker load`, `argv:`, dan cleanup `.tar.gz` serta `.tmp`.
- `playbooks/docker_distribute.yml` & `playbooks/bali_distribute.yml`: Mengecualikan `source_server` dari Phase 3a/4a, menghapus `max_fail_percentage: 0`, mengganti cek `EXISTS`/`LOADED` yang rentan substring match dengan `SIZE=`/`AVAIL=` dan `IMAGE_LOADED`/`IMAGE_MISSING`, menambah deduplikasi host shared-IP Bali (`_primary_host_for_ip`), `sudo -S -p ''` aman via env `SUDO_PASS`, verifikasi pasca-load di Bali, serta `--tags` per fase.
- `playbooks/ping_all.yml`: Menambah tags, preflight `sshpass`, `SSHPASS` env + `no_log: true`, dan dedup ping shared-IP Bali.
- `SYSTEM_MAP.md` & `readme.md`: Menyelaraskan dokumentasi dengan arsitektur dan variabel terbaru.

## Command penting
```bash
ansible-playbook playbooks/docker_distribute.yml --syntax-check
ansible-playbook playbooks/bali_distribute.yml --syntax-check
ansible-playbook playbooks/docker_pull.yml --syntax-check
ansible-playbook playbooks/ping_all.yml --syntax-check
ansible-playbook playbooks/docker_distribute.yml --list-hosts --list-tasks
```

## Verifikasi
- Syntax check seluruh 4 playbook, list-hosts/list-tasks per tag/limit, smoke test lokal Jinja/dedup shared-IP, dan `git grep` secret check pada tracked files.

## Rollback
```bash
git checkout -- .
```
(Hapus juga `inventory/group_vars/all.yml`, `inventory/group_vars/source_server.yml.example`, `history.md`, dan `history/` jika ingin kembali ke state sebelum audit.)

## Catatan / TODO
- Segera rotasi token GitLab PAT dan password SSH (`cikeas_servers` / `bali_servers`) yang sebelumnya tercatat di git history.
- Set `WIKI_LLM_DIR` dan `OBSIDIAN_VAULT` lalu mirror dev history ini jika diperlukan.
- Jalankan `ansible-playbook playbooks/ping_all.yml` dari control node untuk uji koneksi ke cluster nyata.

## Update 13:42 — Fix runtime shell builtin `command -v sshpass` & hardening line match
- Mengganti `ansible.builtin.command` (`argv: [command, -v, sshpass]`) menjadi `ansible.builtin.shell: command -v sshpass` di `roles/03_distribute_image/tasks/main.yml`, `playbooks/docker_distribute.yml` (Phase 3b & 4b), `playbooks/bali_distribute.yml`, dan `playbooks/ping_all.yml` karena `command` adalah shell builtin (bukan binary `/usr/bin/command`).
- Memindahkan `stdin:` agar sejajar `argv:` di `roles/01_pull_image/tasks/main.yml`.
- Mengganti cek `stdout | trim == ...` menjadi cek baris eksak di `stdout_lines` (`'IMAGE_LOADED' in ...`, `'IMAGE_MISSING' in ...`, `'pong' in ...`) agar tahan terhadap banner/MOTD remote `.bashrc`.

## Update 13:55 — Daily-partitioned reports (`reports/YYYY-MM-DD/`) & alasan kegagalan
- Menambahkan `reports/.gitkeep` dan aturan `.gitignore` (`reports/*`, `!reports/.gitkeep`) serta variabel `save_report`, `report_base_dir`, `fail_on_error`, dan `ping_fail_on_error` di `inventory/group_vars/all.yml`.
- Membuat `tasks/record_failure.yml` untuk membersihkan banner OpenSSH (`Warning: Permanently added`) dan mengklasifikasikan error (`UNREACHABLE` timeout/refused/no route/reset, `sshpass rc=5/6`, disk penuh, sudo auth, tar korup, Docker error, relay unreachable) ke `report_results`.
- Membuat `tasks/write_report.yml` dan 4 template (`templates/ping_report.txt.j2`, `templates/bali_distribute_report.txt.j2`, `templates/docker_distribute_report.txt.j2`, `templates/docker_pull_report.txt.j2`) yang menulis report ke `reports/YYYY-MM-DD/<prefix>-YYYYMMDD-HHMMSS.txt`.
- Memasang `ignore_unreachable: true`, `block`/`rescue`, pencatatan `report_results`, dan final report play (`tags: [always, report]`) pada keempat role dan keempat playbook (`ping_all.yml`, `docker_pull.yml`, `bali_distribute.yml`, `docker_distribute.yml`).

## Update 14:03 — Sanitasi username server ke placeholder example
- Mengomentari `remote_user` di `ansible.cfg` (mengikuti `ansible_user` di `inventory/hosts.ini` yang ter-gitignore).
- Mengganti `registry_user` di `inventory/group_vars/all.yml` menjadi `{{ lookup('env', 'DOCKER_REGISTRY_USER') | default('your_registry_user', true) }}`.
- Mengganti seluruh username asli di `inventory/bali_ssh.cfg`, `inventory/establish_jump.sh`, dan `readme.md` menjadi `your_ssh_user` / `<YOUR_SSH_USER>` / `your_registry_user`, serta mengubah link di `SYSTEM_MAP.md` ke path relatif `./`.
