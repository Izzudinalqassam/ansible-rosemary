---
date: 2026-12-06
project: visionaire-deps-ansible
tags: [devlog, ansible, docker, nvidia, fleet]
status: done
---
# Fix install-dependencies & verify-dependencies untuk 100 Server

## Tujuan
Memperbaiki error, silent bug, dan kesiapan operasional skala 100 server pada `playbooks/install-dependencies.yml` dan `playbooks/verify-dependencies.yml`.

## Perubahan
- `roles/nvidia_docker/tasks/main.yml` & `meta/main.yml`:
  - Fix bug `FAILED! 'dict object' has no attribute 'rc'` di server CPU-only (pakai `nvidia_smi_test.rc | default(1)`).
  - Migrasi dari repo `nvidia-docker2` (deprecated) ke `nvidia-container-toolkit` (`libnvidia-container/stable/deb`), hapus file repo lama & bersihkan duplikat `Signed-By`.
  - Gunakan image uji `nvidia/cuda:12.4.1-base-ubuntu22.04` dengan `NVIDIA_DISABLE_REQUIRE=1` (dikontrol `docker_smoke_test`).
- `roles/gpu_facts/tasks/main.yml`:
  - Role bersama untuk deteksi GPU via `/sys/bus/pci/devices` (vendor `0x10de`, class `0x03*`) tanpa bergantung `lspci`/`pciutils`. Dipasang sebagai dependency `meta` di `nvidia_driver`, `nvidia_docker`, dan `verify_deps`.
- `roles/nvidia_driver/tasks/main.yml` & `meta/main.yml`:
  - Pisahkan status driver aktif (`nvidia-smi` rc=0), paket terpasang belum reboot (`dpkg-query`), dan belum terinstall.
  - Reboot dipicu saat driver baru terpasang atau paket ada tapi belum aktif (tidak mengandalkan `/var/run/reboot-required` semata); opsi `reboot_on_pending_reboot` (default `false`).
  - Fail eksplisit jika `ubuntu-drivers` tidak memberi rekomendasi, dukung `nvidia_driver_version` & `nvidia_driver_flavor`.
  - Cek status driver & Secure Boot (`mokutil`) setelah reboot (skip di `--check` mode).
- `roles/docker/tasks/main.yml` & `templates/daemon.json.j2`:
  - Perbaiki set root `/etc/containerd/config.toml` via `lineinfile` dengan regex `^(?:#\s*)?root\s*=` (menangani komentar bawaan `containerd.io` & top-level TOML).
  - Pertahankan `data-root` lama jika sudah ada image/container/volume (kecuali `docker_relocate_existing: true`).
  - Render `daemon.json` secara idempotent dengan `to_nice_json` + `docker_daemon_extra_options`, dan cek binary `nvidia-container-runtime` agar tidak restart 2x.
  - Bersihkan repo docker duplikat untuk mencegah konflik `Signed-By`, dan dukung arsitektur `amd64`/`arm64`.
- `roles/docker_compose/tasks/main.yml`:
  - Tambah `force: true`, verifikasi `checksum` `.sha256`, `retries`, dan penanganan `--check` mode.
- `roles/verify_deps/tasks/main.yml` & `meta/main.yml`:
  - Cek `docker info --format '{{json .Runtimes}}'`, Docker root, dan hindari pesan error ganda versi `docker-compose` saat belum terinstall.
  - Tambah laporan fleet CSV di `reports/verify-<timestamp>.csv` + ringkasan `OK / FAILED / UNREACHABLE`.
- `ansible.cfg`, `.gitignore`, `inventory/group_vars/all.yml`, `inventory/group_vars/all.yml.example`, `playbooks/install-dependencies.yml`, `playbooks/verify-dependencies.yml`, `README.md`:
  - Konfigurasi `forks = 30`, `retry_files_enabled = True` (`./retry/`), `log_path = ./logs/ansible.log`, `profile_tasks`, `timer`, `retries = 3`.
  - Tambah `timeout 300 cloud-init status --wait` dan `apt` `lock_timeout: "{{ apt_lock_timeout }}"` (600s) + retry download.
  - Mask credential di `all.yml.example` (`***` di log/history).

## Command penting
```bash
# Validasi syntax seluruh playbook
ansible-playbook playbooks/install-dependencies.yml --syntax-check
ansible-playbook playbooks/verify-dependencies.yml --syntax-check
ansible-playbook playbooks/full-deploy.yml --syntax-check
ansible-playbook site.yml --syntax-check

# Canary & rollout 100 server (rekomendasi)
ansible-playbook playbooks/install-dependencies.yml --limit 192.168.101.147 --check --diff
ansible-playbook playbooks/install-dependencies.yml --limit 192.168.101.147
ansible-playbook playbooks/verify-dependencies.yml --limit 192.168.101.147
ansible-playbook playbooks/install-dependencies.yml --limit @retry/install-dependencies.retry
```

## Verifikasi
- `ansible-playbook --syntax-check` lulus (exit 0) untuk `install-dependencies.yml`, `verify-dependencies.yml`, `full-deploy.yml`, dan `site.yml`.
- Render `roles/docker/templates/daemon.json.j2` menghasilkan JSON valid untuk skenario CPU-only, GPU, dan GPU + `docker_daemon_extra_options`.
- Uji regex `^(?:#\s*)?root\s*=` lulus pada semua variasi baris `#root =`, `# root =`, `root =`, tanpa menyentuh key nested/lainnya.
- `git diff --check` bersih (exit 0).
- Catatan: belum dijalankan ke server target secara live (`--check` / eksekusi SSH nyata belum dilakukan).

## Rollback
- Restore file role/playbook/config via `git checkout -- ansible.cfg playbooks/ roles/ inventory/group_vars/all.yml.example README.md` dan hapus folder baru `roles/gpu_facts/` serta `roles/*/meta/` jika ingin kembali ke versi sebelum perbaikan.

## Catatan / TODO
- Pindahkan `ansible_ssh_pass` dan `ansible_become_pass` di `inventory/group_vars/all.yml` ke `ansible-vault`.
- Salin devlog ini ke `$WIKI_LLM_DIR` dan `$OBSIDIAN_VAULT/DevHistory/` setelah path dikonfirmasi user.
- [[2026-11-29_ansible-audit-and-fix]]
