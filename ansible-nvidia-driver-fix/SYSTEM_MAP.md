# SYSTEM_MAP.md

## Tujuan
Project Ansible untuk mendiagnosis dan memulihkan masalah driver NVIDIA secara otomatis di banyak server GPU Ubuntu sekaligus, dengan dua jalur remediasi:
1. **NVML Driver/library version mismatch (`MISMATCH`)** → Reboot server → verifikasi `nvidia-smi` → `apt-mark hold` + blacklist `unattended-upgrades` (otomatis eskalasi ke clean reinstall jika setelah reboot masih gagal).
2. **`NVIDIA-SMI has failed because it couldn't communicate with the NVIDIA driver` (`COMM_FAILED`) / `NO_DRIVER`** → Deteksi driver yang direkomendasikan sesuai GPU (`ubuntu-drivers devices`) dan verifikasi ketersediaannya di apt sebelum purge → unhold & purge bersih paket driver lama tanpa menyentuh `nvidia-docker*` / `nvidia-container-*` / `libnvidia-container*` → install driver rekomendasi → cek DKMS → reboot → verifikasi `nvidia-smi` → `apt-mark hold`.

## Entry Points
- `playbooks/ping_all.yml`: Cek konektivitas SSH & hak akses `sudo` seluruh server target.
- `playbooks/check_nvidia.yml`: Audit **read-only** seluruh fleet (`nvidia_diagnose` → `nvidia_report` mode `check`).
- `playbooks/fix_nvidia.yml`: Alur utama 5 play:
  1. **PHASE 1 (`target_hosts`)**: `nvidia_diagnose` + tampilkan tabel awal + daftarkan dynamic groups (`nvidia_mismatch_targets`, `nvidia_reinstall_targets`, `nvidia_hold_targets`).
  2. **PHASE 2A (`nvidia_mismatch_targets`, `serial: fix_serial`)**: `nvidia_fix_mismatch`.
  3. **PHASE 2B (`nvidia_reinstall_targets`, `serial: fix_serial`)**: `nvidia_fix_reinstall`.
  4. **PHASE 2C (`nvidia_hold_targets`)**: `nvidia_hold` tanpa reboot untuk server sehat yang belum ter-hold.
  5. **PHASE 3 (`target_hosts`)**: `nvidia_report` mode `fix` (cetak tabel ringkasan + simpan ke `reports/YYYY-MM-DD/`).
- `playbooks/hold_nvidia.yml`: Hold/unhold mandiri tanpa reboot (`-e nvidia_hold_action=hold|unhold`).

## Roles & Tanggung Jawab
- `roles/nvidia_diagnose/`: Deteksi GPU via sysfs (`0x10de`, class `0x03*`), cek `uname -r`, Secure Boot, status `dpkg`/`apt-mark showhold`/blacklist, klasifikasi `nvidia-smi` (`OK`, `MISMATCH`, `COMM_FAILED`, `NO_DRIVER`, `OTHER_ERROR`, `NO_GPU`), dan preview paket rekomendasi.
- `roles/nvidia_hold/`: Idempotent `apt-mark hold`/`unhold` paket driver & toolkit + kelola `/etc/apt/apt.conf.d/99nvidia-hold-unattended`.
- `roles/nvidia_fix_mismatch/`: Rolling reboot + verifikasi `nvidia-smi` + `nvidia_hold` + eskalasi ke `nvidia_fix_reinstall` jika `escalate_mismatch_to_reinstall=true`.
- `roles/nvidia_fix_reinstall/`: Tunggu apt/dpkg lock -> pasang prasyarat & `linux-headers-$(uname -r)` -> pilih paket rekomendasi sesuai GPU & verifikasi `apt-cache show` sebelum purge -> unhold & surgical purge driver lama -> install driver target -> cek DKMS -> reboot -> verifikasi -> `nvidia_hold` -> diagnostik Secure Boot/dmesg bila gagal.
- `roles/nvidia_report/`: Agregasi `hostvars` dari `ansible_play_hosts_all` (berjalan di `localhost`, kompatibel dengan `--limit`), render `check_table.j2` / `summary_table.j2`, simpan report harian ke `reports/YYYY-MM-DD/`.

## Alur Data & Konfigurasi
- `ansible.cfg`: `stdout_callback = community.general.yaml`, `display_skipped_hosts = False`, `log_path = ./logs/ansible.log`.
- `inventory/hosts.ini` (gitignored; template di `inventory/hosts.ini.example`): group `[gpu_servers]`.
- `inventory/group_vars/all.yml` (gitignored; template di `inventory/group_vars/all.yml.example`): credential SSH/sudo, `fix_serial`, `nvidia_driver_version`, `nvidia_driver_flavor`, `escalate_mismatch_to_reinstall`, `dry_run`, timeout, & opsi report.
- `reports/` & `logs/`: output runtime (gitignored, hanya `.gitkeep` yang di-commit).
