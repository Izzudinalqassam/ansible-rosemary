---
date: 2026-12-07
project: visionaire-deps-ansible
tags: [devlog, ansible, nvidia, hold, verify]
status: done
---
# Auto-HOLD Driver NVIDIA saat verify-dependencies.yml

## Tujuan
Menjadikan `playbooks/verify-dependencies.yml` otomatis menerapkan `apt-mark hold` dan blacklist `unattended-upgrades` pada server GPU setelah `nvidia-smi` terverifikasi aktif.

## Perubahan
- `roles/nvidia_hold/defaults/main.yml` & `tasks/main.yml`: role reusable baru untuk `apt-mark hold` secara idempotent (`comm -23`) dan menulis `/etc/apt/apt.conf.d/99nvidia-hold-unattended`.
- `roles/verify_deps/tasks/main.yml`: import `nvidia_hold` setelah `Verifikasi: NVIDIA Runtime terdaftar di Docker` dan sebelum `Verifikasi: NVIDIA Driver di-HOLD` (syarat: `has_nvidia_gpu`, `verify_nvidia_smi.rc == 0`, `nvidia_hold_packages`, dan `verify_enforce_nvidia_hold`).
- `roles/nvidia_driver/tasks/main.yml` & `roles/nvidia_docker/tasks/main.yml`: hapus duplikasi logic hold inline, diganti memanggil `import_role: name: nvidia_hold`.
- `inventory/group_vars/all.yml` & `all.yml.example`: tambah `verify_enforce_nvidia_hold: true`.
- `playbooks/verify-dependencies.yml` & `README.md`: perbarui dokumentasi side effects dan opsi mode read-only (`-e "verify_enforce_nvidia_hold=false"`).

## Command penting
```bash
ansible-playbook playbooks/verify-dependencies.yml --syntax-check
ansible-playbook playbooks/verify-dependencies.yml --list-tasks
ansible-playbook site.yml --tags verify --list-tasks
# Mode read-only tanpa auto-hold:
ansible-playbook playbooks/verify-dependencies.yml -e "verify_enforce_nvidia_hold=false"
```

## Verifikasi
- `--syntax-check` lulus (exit 0) pada `install-dependencies.yml`, `verify-dependencies.yml`, `full-deploy.yml`, dan `site.yml`.
- `--list-tasks` pada `verify-dependencies.yml` dan `site.yml --tags verify` memastikan `nvidia_hold` berjalan setelah `Verifikasi: NVIDIA Runtime terdaftar di Docker` dan sebelum `Verifikasi: NVIDIA Driver di-HOLD`, dengan tag `[verify]`.
- `git diff --check` bersih (`GIT_DIFF_CHECK_CLEAN`).

## Rollback
- Set `verify_enforce_nvidia_hold: false` di `inventory/group_vars/all.yml` untuk menonaktifkan auto-hold saat verify tanpa mengubah kode role.

## Catatan / TODO
- [[2026-12-06_fix-install-verify-fleet]]
