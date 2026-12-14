---
date: 2026-12-14
project: ansible-nvidia-driver-fix
tags: [devlog, ansible, nvidia, gpu]
status: done
---
# Inisialisasi ansible-nvidia-driver-fix

## Tujuan
Membangun project Ansible mandiri di `ansible-alqa/ansible-nvidia-driver-fix` untuk mendiagnosis dan memulihkan error driver NVIDIA (`NVML mismatch` maupun `couldn't communicate with the NVIDIA driver`) secara massal dan idempotent.

## Perubahan
- `ansible.cfg`, `.gitignore`, `inventory/hosts.ini.example`, `inventory/group_vars/all.yml.example`: Konfigurasi dasar Ansible, ignore file sensitif/runtime, dan template inventory bersih tanpa credential asli.
- `roles/nvidia_diagnose/`: Deteksi GPU via sysfs (`0x10de`, class `0x03*`), probe kernel/Secure Boot/hold, klasifikasi `OK`, `MISMATCH`, `COMM_FAILED`, `NO_DRIVER`, `OTHER_ERROR`, `NO_GPU`, serta preview rekomendasi `ubuntu-drivers`.
- `roles/nvidia_hold/`: Idempotent `apt-mark hold`/`unhold` paket NVIDIA + manajemen `/etc/apt/apt.conf.d/99nvidia-hold-unattended`.
- `roles/nvidia_fix_mismatch/`: Rolling reboot untuk error `MISMATCH`, verifikasi `nvidia-smi`, auto-hold, dan eskalasi otomatis ke `nvidia_fix_reinstall` bila pasca-reboot tetap gagal.
- `roles/nvidia_fix_reinstall/`: Wait apt/dpkg lock, pasang `ubuntu-drivers-common` + `dkms` + `build-essential` + `linux-headers-$(uname -r)`, deteksi paket rekomendasi GPU & verifikasi `apt-cache show` sebelum purge, surgical purge paket driver lama (melindungi `nvidia-docker*`, `nvidia-container-*`, `libnvidia-container*`), install driver rekomendasi, cek DKMS, reboot, verifikasi, dan auto-hold.
- `roles/nvidia_report/` + `templates/{check_table,summary_table}.j2`: Agregasi `ansible_play_hosts_all` dari `localhost`, output tabel terminal rapi, dan arsip laporan harian di `reports/YYYY-MM-DD/`.
- `playbooks/{ping_all,check_nvidia,fix_nvidia,hold_nvidia}.yml`: Entry points operasional.
- `README.md`, `SYSTEM_MAP.md`: Dokumentasi operasional dan arsitektur.

## Command penting
```bash
ansible-playbook -i inventory/hosts.ini.example --syntax-check playbooks/ping_all.yml playbooks/check_nvidia.yml playbooks/fix_nvidia.yml playbooks/hold_nvidia.yml
ansible-inventory -i inventory/hosts.ini.example --list
```

## Verifikasi
- Syntax check seluruh 4 playbook, inventory resolution, unit test parser `ubuntu-drivers`, unit test regex purge, dan render template Jinja2 (dijalankan setelah selesai menulis file).

## Rollback
```bash
rm -rf /home/rosemary/ansible-alqa/ansible-nvidia-driver-fix
```

## Catatan / TODO
- Salin `inventory/hosts.ini.example` -> `inventory/hosts.ini` dan `inventory/group_vars/all.yml.example` -> `inventory/group_vars/all.yml`, lalu uji dengan `check_nvidia.yml` dan `fix_nvidia.yml -e dry_run=true`.
- `[[ansible-node-healthcheck]]`, `[[visionaire-deps-ansible]]`
