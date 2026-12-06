# History

## 2026-12-06 17:10 — Fix install-dependencies & verify-dependencies untuk skala 100 server
- **Status:** done
- **Diubah:** `ansible.cfg`, `.gitignore`, `inventory/group_vars/all.yml`, `inventory/group_vars/all.yml.example`, `playbooks/install-dependencies.yml`, `playbooks/verify-dependencies.yml`, `roles/gpu_facts/`, `roles/nvidia_driver/`, `roles/docker/`, `roles/nvidia_docker/`, `roles/docker_compose/`, `roles/verify_deps/`, `README.md` — perbaiki bug server non-GPU (`nvidia_smi_test.rc`), migrasi `nvidia-docker2` ke `nvidia-container-toolkit`, perbaiki deteksi GPU via sysfs, perbaiki konfigurasi root containerd & keamanan data-root Docker, tambah retry/timeout/forks/CSV fleet report untuk rollout 100 server.
- **Blocker:** none
- **Last State / Next Step:** Semua playbook lulus `--syntax-check`, template `daemon.json.j2` dan regex containerd tervalidasi. Siap uji canary (`--check` lalu eksekusi nyata) ke 1–5 server sebelum rollout bertahap ke 100 server. Disarankan memindahkan `ansible_ssh_pass` & `ansible_become_pass` (`***`) di `inventory/group_vars/all.yml` ke `ansible-vault`.
