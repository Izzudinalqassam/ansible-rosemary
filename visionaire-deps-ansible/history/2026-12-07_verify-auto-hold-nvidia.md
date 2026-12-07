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

---

# Tambahan: Auto-Reboot saat `NVML: Driver/library version mismatch` di `verify-dependencies.yml`

## Tujuan
Menangani server GPU yang gagal `nvidia-smi` akibat `NVML: Driver/library version mismatch` (umum terjadi setelah auto-update driver sebelum reboot) dengan otomatis reboot, verifikasi ulang `nvidia-smi`, lalu langsung mengunci paket via `nvidia_hold`.

## Perubahan
- `inventory/group_vars/all.yml` & `all.yml.example`: tambah `verify_reboot_on_nvml_mismatch: true`.
- `roles/verify_deps/tasks/main.yml`:
  - Pindahkan cek awal `nvidia-smi` (`verify_nvidia_smi_initial`) ke bagian paling atas sebelum cek Docker/Runtime.
  - Deteksi `Driver/library version mismatch` (`nvidia_nvml_mismatch`) -> `ansible.builtin.reboot` -> cek ulang `verify_nvidia_smi_after_reboot` -> set `verify_nvidia_smi` final.
  - Jika pasca-reboot `nvidia-smi` OK, langsung masuk `nvidia_hold` lalu `verify_nvidia_hold` menjadi `held` (`OK`).
  - Perjelas pesan debug `NVIDIA Driver` (menandai pemulihan auto-reboot atau menampilkan potongan error 1 baris saat gagal).
- `playbooks/verify-dependencies.yml` & `README.md`: dokumentasi auto-reboot NVML mismatch & mode read-only.

## Command penting
```bash
ansible-playbook playbooks/verify-dependencies.yml --limit 192.168.103.88
# Mode tanpa reboot & tanpa hold:
ansible-playbook playbooks/verify-dependencies.yml -e "verify_enforce_nvidia_hold=false verify_reboot_on_nvml_mismatch=false"
```

## Verifikasi
- `--syntax-check` lulus untuk `install-dependencies.yml`, `verify-dependencies.yml`, `full-deploy.yml`, dan `site.yml`.
- `--list-tasks` pada `verify-dependencies.yml` dan `site.yml --tags verify` memastikan urutan: `gpu_facts` -> `nvidia-smi` -> deteksi NVML mismatch -> reboot -> re-check -> Docker/Runtime -> `nvidia_hold` -> `verify_nvidia_hold` -> CSV.
- Uji Jinja2 untuk skenario `cpu_only`, `gpu_ok`, `gpu_mismatch_reboot_ok`, dan `gpu_other_err` sesuai harapan.
- `git diff --check` bersih.

---

# Tambahan: Fix False-Negative `hold ok installed` & Race Condition `Docker service` Pasca-Reboot

## Tujuan
Menghilangkan 2 false-negative pada `verify-dependencies.yml` setelah auto-reboot & auto-hold di `192.168.103.88`.

## Perubahan
- `roles/verify_deps/tasks/main.yml`, `roles/nvidia_hold/tasks/main.yml`, `roles/nvidia_driver/tasks/main.yml`: ubah filter `awk '$1=="install" && $3=="installed"'` menjadi `awk '($1=="install" || $1=="hold") && $3=="installed"'` karena `apt-mark hold` mengubah status dpkg dari `install` menjadi `hold`.
- `roles/verify_deps/tasks/main.yml`: pindahkan `Verifikasi: Docker data-root aktif` (`docker info`) sebelum `Verifikasi: Docker service aktif` (`systemctl is-active docker`) serta tambahkan retry (`retries: 24`, `delay: 5`) saat status masih `activating` atau baru selesai auto-reboot.

## Command penting
```bash
ansible-playbook playbooks/verify-dependencies.yml --limit 192.168.103.88
```

## Verifikasi
- `--syntax-check` lulus untuk `install-dependencies.yml`, `verify-dependencies.yml`, `full-deploy.yml`, dan `site.yml`.
- `--list-tasks` memastikan `Verifikasi: Docker data-root aktif` berjalan sebelum `Verifikasi: Docker service aktif`.
- Uji bash `dpkg-query` (`hold ok installed`, `install ok installed`, `deinstall ok config-files`) lulus (`DPKG_HOLD_AWK_OK`).
- `git diff --check` bersih.

---

# Tambahan: Auto-Detect `-open` vs Proprietary Sesuai GPU & Batch Rollout (`serial`)

## Tujuan
Menghindari salah instalasi `-open` pada GPU Pascal (mis. Tesla P4) dalam fleet campuran dan menerapkan rollout bertahap per batch di `install-dependencies.yml` agar aman untuk 15–100 server.

## Perubahan
- `roles/nvidia_driver/tasks/main.yml`:
  - Jalankan `ubuntu-drivers devices` dan cek apakah GPU mendukung modul `-open` (`gpu_supports_open`, backslash-free regex `nvidia-driver-[0-9]+-open([^a-zA-Z0-9-]|$)`).
  - Pada `nvidia_driver_flavor: "auto"`, hanya pilih `-open` jika `gpu_supports_open` true DAN paket tersedia di apt.
- `playbooks/install-dependencies.yml`:
  - Gabungkan Play 2 (`nvidia_driver`) dan Play 3 (`docker`, `nvidia_docker`, `docker_compose`) menjadi 1 Play `[2/2]` dengan `serial: "{{ install_batch_size | default(5) }}"` dan `max_fail_percentage: "{{ install_max_fail_percentage | default(30) }}"`.
- `README.md`: dokumentasikan panduan ukuran batch (15 / 20 / 100 server), progressive canary `[2,5,10]`, dan perilaku `nvidia_driver_flavor: "auto"`.

## Command penting
```bash
# Default 5 server per batch:
ansible-playbook playbooks/install-dependencies.yml
# Custom ukuran batch / progressive canary:
ansible-playbook playbooks/install-dependencies.yml -e "install_batch_size=10"
ansible-playbook playbooks/install-dependencies.yml -e '{"install_batch_size":[2,5,10]}'
```

## Verifikasi
- `--syntax-check` lulus untuk `install-dependencies.yml`, `verify-dependencies.yml`, `full-deploy.yml`, dan `site.yml`.
- `--list-tasks` pada `install-dependencies.yml` dan `site.yml --tags deps` terverifikasi rapi.
- Simulasi `ansible-playbook` untuk 4 skenario (`tesla_p4_auto`, `rtx4090_auto`, `t4_pin550_auto`, `tesla_p4_pin550_auto`) seluruhnya PASS.
- `git diff --check` bersih.

---

# Tambahan: Fix `full-deploy.yml` & Sembunyikan `compose-examples/` dari Git

## Tujuan
Memperbaiki bug urutan/multi-server/`--check` pada `full-deploy.yml` beserta role pendukungnya, serta mengeluarkan `compose-examples/` dari tracking Git tanpa menghapus file lokal.

## Perubahan
- `.gitignore` & `git rm -r --cached compose-examples`: abaikan & untrack `compose-examples/` (9 folder lokal tetap utuh di disk).
- `playbooks/full-deploy.yml`: pindahkan `set-timezone.yml` setelah `install-dependencies.yml` agar Bootstrap Python3 jalan terlebih dahulu di server fresh.
- `roles/set_timezone/tasks/main.yml` & `roles/init_folders/tasks/main.yml`: tambah `check_mode: false` dan guard `not ansible_check_mode` agar aman dijalankan dengan `--check`.
- `playbooks/init-services.yml` & `roles/init_services/tasks/*`:
  - `target_ip` default `"auto"` → memakai IP masing-masing server (`ansible_host | default(inventory_hostname)`), aman untuk multi-server.
  - `all_services` di-dedup dengan `| unique`, `needs_analytic_volume | bool`, `copy` memakai `backup: yes`, `replace_ip.yml` dibatasi ke `all_services` dan aman di `--check`.

## Command penting
```bash
git rm -r --cached compose-examples
ansible-playbook playbooks/full-deploy.yml --syntax-check
ansible-playbook playbooks/full-deploy.yml -e "target_ip=auto optional_services_input=v4,liodra"
```

## Verifikasi
- `--syntax-check` lulus untuk seluruh 7 playbook (`full-deploy.yml`, `set-timezone.yml`, `init-folders.yml`, `init-services.yml`, `install-dependencies.yml`, `verify-dependencies.yml`, `site.yml`).
- `--list-tasks` memastikan urutan play: `install-dependencies` → `set-timezone` → `verify-dependencies` → `init-folders` → `init-services`.
- `git ls-files compose-examples` = `0`, folder lokal `compose-examples/` = `9`, `git check-ignore -v` cocok dengan `visionaire-deps-ansible/.gitignore`.
- Uji `resolved_target_ip` (`auto`, `""`, custom IP) dan `all_services | unique` lulus di `ansible-playbook`.
- `git diff --check` bersih.
