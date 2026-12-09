---
date: 2026-12-09
project: visionaire-deps-ansible
tags: [devlog, ansible, verify-dependencies, html-report]
status: done
---
# Hapus Terminal Snapshot `NVIDIA Docker Runtime & Package Hold` dari `deps-audit`

## Tujuan
Menghilangkan blok bukti terminal `docker info | grep -i runtimes && apt-mark showhold | grep -E 'nvidia|libnvidia'` dari laporan HTML/PDF `deps-audit` karena daftar paket NVIDIA yang di-hold terlalu panjang, sementara pengecekan status Hold & Runtime tetap berjalan normal dan tetap tampil di tile status.

## Perubahan
- `roles/verify_deps/tasks/main.yml`: hapus task `Verifikasi: Capture bukti daftar paket NVIDIA yang di-hold (dokumentasi PDF)` (`verify_nvidia_hold_list`), hapus `_nv_hold_out`, dan hapus item `NVIDIA Docker Runtime & Package Hold` dari `_gpu_evidence`.
- `README.md`, `history.md`: sesuaikan dokumentasi.

## Command penting
```bash
cd /home/rosemary/ansible-alqa/visionaire-deps-ansible
ansible-playbook playbooks/verify-dependencies.yml --syntax-check
ansible-playbook playbooks/full-deploy.yml --syntax-check
```

## Verifikasi
- `--syntax-check` untuk `verify-dependencies.yml` & `full-deploy.yml` lulus.
- `git diff --check` bersih dan `apt-mark showhold` hanya tersisa pada task verifikasi status hold (bukan di `evidence`).

## Rollback
```bash
git checkout -- visionaire-deps-ansible/roles/verify_deps/tasks/main.yml
```

## Catatan / TODO
- Jalankan ulang `ansible-playbook playbooks/verify-dependencies.yml` untuk menghasilkan report baru tanpa blok terminal `apt-mark showhold`.
