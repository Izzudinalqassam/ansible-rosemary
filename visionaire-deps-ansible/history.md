# History

## 2026-12-06 17:28 — Validasi node CPU-only (Mini PC/NUC) vs GPU & auto-HOLD driver NVIDIA
- **Status:** done
- **Diubah:** `inventory/group_vars/all.yml`, `inventory/group_vars/all.yml.example`, `roles/gpu_facts/tasks/main.yml`, `roles/nvidia_driver/tasks/main.yml`, `roles/nvidia_docker/tasks/main.yml`, `roles/verify_deps/tasks/main.yml`, `README.md` — tambah `expect_gpu` (`"auto"` / `true` / `false`) dan `node_type` (`GPU` / `CPU-only`), tambah auto-HOLD (`apt-mark hold` + `/etc/apt/apt.conf.d/99nvidia-hold-unattended`) untuk paket driver NVIDIA & NVIDIA Container Toolkit, serta verifikasi status hold + ringkasan GPU/CPU-only di laporan CSV fleet.
- **Blocker:** none
- **Last State / Next Step:** Semua playbook lulus `--syntax-check`, bash hold/verify logic teruji, dan `git diff --check` bersih. Siap canary run (`--limit <host>`) ke server GPU maupun Mini PC/Intel NUC.

## 2026-12-06 17:10 — Fix install-dependencies & verify-dependencies untuk skala 100 server
- **Status:** done
- **Diubah:** `ansible.cfg`, `.gitignore`, `inventory/group_vars/all.yml`, `inventory/group_vars/all.yml.example`, `playbooks/install-dependencies.yml`, `playbooks/verify-dependencies.yml`, `roles/gpu_facts/`, `roles/nvidia_driver/`, `roles/docker/`, `roles/nvidia_docker/`, `roles/docker_compose/`, `roles/verify_deps/`, `README.md` — perbaiki bug server non-GPU (`nvidia_smi_test.rc`), migrasi `nvidia-docker2` ke `nvidia-container-toolkit`, perbaiki deteksi GPU via sysfs, perbaiki konfigurasi root containerd & keamanan data-root Docker, tambah retry/timeout/forks/CSV fleet report untuk rollout 100 server.
- **Blocker:** none
- **Last State / Next Step:** Semua playbook lulus `--syntax-check`, template `daemon.json.j2` dan regex containerd tervalidasi. Siap uji canary (`--check` lalu eksekusi nyata) ke 1–5 server sebelum rollout bertahap ke 100 server. Disarankan memindahkan `ansible_ssh_pass` & `ansible_become_pass` (`***`) di `inventory/group_vars/all.yml` ke `ansible-vault`.
