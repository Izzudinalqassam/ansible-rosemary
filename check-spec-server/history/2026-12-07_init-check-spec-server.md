---
date: 2026-12-07
project: check-spec-server
tags: [devlog, ansible, inventory, hardware, audit]
status: done
---
# Inisialisasi Project check-spec-server

## Tujuan
Membangun project Ansible read-only untuk mengumpulkan detail spesifikasi hardware & OS (serial number, CPU, storage, GPU, RAM per DIMM/merk) dari Bare-Metal Server, Intel NUC / Mini PC, maupun VM dan mengekspornya ke CSV, Markdown, HTML, dan JSON.

## Perubahan
- `roles/collect_spec/files/collect_hw_spec.py` & `tasks/main.yml`: collector Python3 stdlib stand-alone yang membaca `dmidecode` (+ fallback sysfs), `lscpu` (+ `/proc/cpuinfo`), `/proc/meminfo` + DIMM slots, `lsblk` (+ `/sys/block`), `df`, `nvidia-smi` + `lspci`/sysfs, dan `ip -j addr`.
- `roles/export_report/`: agregasi kapasitas fleet dan export 4 format ke `reports/server-specs-<timestamp>.{csv,md,html,json}` (whitespace CSV dirapikan dengan `-%}` agar tanpa baris kosong).
- `playbooks/check-spec.yml`, `ansible.cfg`, `.gitignore`, `inventory/*.example`, `SYSTEM_MAP.md`, `README.md`.

## Command penting
```bash
ansible-playbook playbooks/check-spec.yml --syntax-check
ansible-playbook playbooks/check-spec.yml
ansible-playbook playbooks/check-spec.yml -e "install_missing_tools=true"
```

## Verifikasi
- `--syntax-check` dan `--list-tasks` pada `playbooks/check-spec.yml` lulus.
- `python3 roles/collect_spec/files/collect_hw_spec.py` berjalan sukses dan menghasilkan JSON terstruktur lengkap di mesin lokal.
- Render template CSV (24 kolom x 5 baris konsisten tanpa baris kosong), Markdown, dan HTML interaktif teruji dengan gabungan data lokal + mock Dell R740 (2x Tesla P4, 4x32GB Samsung DDR4) + mock Intel NUC12 (2x16GB Crucial DDR4, NVMe, Intel iGPU) + unreachable host.
- `git check-ignore` & `git diff --check` bersih.

## Rollback
- Tidak ada perubahan state pada server target secara default (`install_missing_tools: false`). Hapus folder `check-spec-server/` jika ingin membatalkan project ini.

## Catatan / TODO
- Isi IP & credential di `inventory/hosts.ini` dan `inventory/group_vars/all.yml`, lalu jalankan `ansible-playbook playbooks/check-spec.yml`.
