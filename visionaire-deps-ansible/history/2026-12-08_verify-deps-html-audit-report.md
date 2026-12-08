---
date: 2026-12-08
project: visionaire-deps-ansible
tags: [devlog, ansible, verify-dependencies, html-report, audit]
status: done
---
# Laporan Audit HTML Interaktif (`deps-audit-<ts>.html`) pada `verify-dependencies.yml`

## Tujuan
Mengubah output laporan fleet `playbooks/verify-dependencies.yml` menjadi laporan HTML interaktif yang mudah dibaca (`reports/deps-audit-<timestamp>.html`) lengkap dengan Export CSV langsung dari browser.

## Perubahan
- `roles/verify_deps/tasks/main.yml`: tambah task read-only `Verifikasi: Identitas host (hostname, OS, kernel, GPU model)`, bangun fakta terstruktur `verify_audit` per host, hitung ringkasan fleet (`fleet_total_gpu_units`, `fleet_nvidia_held`), render CSV in-memory via `deps-audit.csv.j2`, dan tulis 1 file `reports/deps-audit-<ts>.html` menggunakan `deps-audit.html.j2`.
- `roles/verify_deps/templates/deps-audit.csv.j2`: template CSV 16 kolom (dirender in-memory ke dalam HTML untuk Export CSV).
- `roles/verify_deps/templates/deps-audit.html.j2`: UI HTML offline interaktif (Card View & Table View matrix, KPI strip klik, filter `All / OK / Failed / Unreachable / GPU / CPU-only`, search box, 8 tile status cek per host, callout error & perintah fix per host gagal/unreachable, serta tombol Export CSV filtered & all dengan UTF-8 BOM `\uFEFF`).
- `playbooks/verify-dependencies.yml`, `inventory/group_vars/all.yml.example`, `README.md`, `SYSTEM_MAP.md`, `history.md`: sinkronisasi dokumentasi & arsitektur.

## Command penting
```bash
cd /home/rosemary/ansible-alqa/visionaire-deps-ansible
ansible-playbook playbooks/verify-dependencies.yml --syntax-check
ansible-playbook playbooks/full-deploy.yml --syntax-check
```

## Verifikasi
- `--syntax-check` untuk `verify-dependencies.yml` dan `full-deploy.yml` lulus (`exit 0`).
- Test lokal ke `localhost` (`ansible-playbook -i /tmp/test_vdeps_inv.ini playbooks/verify-dependencies.yml ...`): menghasilkan 1 file `deps-audit-*.html` (tanpa `.csv` terpisah di disk) tepat sebelum task `STOP — dependency verification gagal`; payload CSV tervalidasi 16 kolom dan 0 token Jinja tersisa.
- Synthetic 4-host render test (`GPU OK`, `CPU-only OK`, `GPU FAILED`, `UNREACHABLE`) memverifikasi seluruh badge, callout kegagalan, `Auto-Rebooted (NVML)`, dan 5 baris x 16 kolom CSV.

## Rollback
```bash
git checkout -- visionaire-deps-ansible/
```

## Catatan / TODO
- Jalankan `ansible-playbook playbooks/verify-dependencies.yml` ke fleet `visionaire_servers` lalu buka `reports/deps-audit-<timestamp>.html` di browser.
