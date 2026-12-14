# History

## 2026-12-14 14:25 — Tambah project baru ansible-nvidia-driver-fix
- **Status:** done
- **Diubah:** `ansible-nvidia-driver-fix/` (project baru lengkap dengan roles, playbooks, templates, README, SYSTEM_MAP, history) — otomasi diagnose & auto-fix massal untuk NVIDIA driver `MISMATCH` (reboot + hold / eskalasi) dan `COMM_FAILED`/`NO_DRIVER` (surgical purge tanpa menghapus `nvidia-container-*`, install rekomendasi GPU, DKMS, reboot, hold).
- **Blocker:** none
- **Last State / Next Step:** Project tervalidasi secara sintaks, template rendering, parser `ubuntu-drivers`, dan regex purge. Siap dipakai setelah mengisi `inventory/hosts.ini` & `inventory/group_vars/all.yml` dari file `.example`.

## 2026-12-10 14:03 — Sanitasi username server asli di seluruh file tracked ansible-alqa
- **Status:** done
- **Diubah:** `ansible-compose-update/ansible.cfg`, `ansible-docker-image-cleanup/ansible.cfg`, `ansible-docker-dist/{ansible.cfg,inventory/group_vars/all.yml,inventory/bali_ssh.cfg,inventory/establish_jump.sh,readme.md,SYSTEM_MAP.md}`, `ansible-node-healthcheck/{inventory/group_vars/all.yml.example,inventory/hosts.ini.example,README.md,history.md,history/2026-12-09_init-ansible-node-healthcheck.md}` — menghapus/mengganti seluruh username server asli pada file tracked menjadi placeholder example (`your_ssh_user`, `/home/your_ssh_user`, `your_registry_user`), tanpa mengubah `inventory/hosts.ini` maupun `group_vars/*.yml` yang ter-gitignore.
- **Blocker:** none
- **Last State / Next Step:** Semua file tracked bersih dari username asli, dan inventory lokal di tiap subproject tetap resolve `ansible_user` dengan benar.
