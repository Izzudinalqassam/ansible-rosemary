# History

## 2026-12-10 14:03 — Sanitasi username server ke placeholder example
- **Status:** done
- **Diubah:** `ansible.cfg`, `inventory/group_vars/all.yml`, `inventory/bali_ssh.cfg`, `inventory/establish_jump.sh`, `readme.md`, `SYSTEM_MAP.md` — menghapus/mengganti username server asli dan registry user menjadi placeholder (`your_ssh_user`, `DOCKER_REGISTRY_USER` / `your_registry_user`) serta mengubah link absolut di `SYSTEM_MAP.md` ke path relatif; file gitignored (`inventory/hosts.ini`, `group_vars/bali_servers.yml`, `cikeas_servers.yml`) tidak diubah.
- **Blocker:** none
- **Last State / Next Step:** Seluruh file tracked bersih dari username asli, eksekusi lokal tetap memakai inventory ter-gitignore.

## 2026-12-10 13:55 — Tambah sistem report partisi harian (reports/YYYY-MM-DD/) & alasan kegagalan
- **Status:** done
- **Diubah:** `.gitignore`, `inventory/group_vars/all.yml`, `reports/.gitkeep`, `tasks/record_failure.yml`, `tasks/write_report.yml`, `templates/*.txt.j2`, `roles/01..04/tasks/main.yml`, `playbooks/*.yml`, `SYSTEM_MAP.md`, `readme.md` — menambahkan output report tabel berpartisi harian `reports/YYYY-MM-DD/<prefix>-YYYYMMDD-HHMMSS.txt` untuk seluruh playbook beserta klasifikasi alasan `FAILED` / `UNREACHABLE` (timeout, auth `sshpass rc=5`, sudo, disk penuh, relay unreachable, dll.).
- **Blocker:** none
- **Last State / Next Step:** Seluruh playbook siap dipakai dan otomatis membuat report harian di `reports/YYYY-MM-DD/`. Uji live dengan `ansible-playbook playbooks/ping_all.yml`.

## 2026-12-10 13:42 — Fix runtime bug command -v sshpass, stdin placement, & stdout_lines match
- **Status:** done
- **Diubah:** `roles/03_distribute_image/tasks/main.yml`, `roles/01_pull_image/tasks/main.yml`, `playbooks/docker_distribute.yml`, `playbooks/bali_distribute.yml`, `playbooks/ping_all.yml` — mengganti `ansible.builtin.command` (`argv: [command, -v, sshpass]`) menjadi `ansible.builtin.shell: command -v sshpass` (karena `command` adalah shell builtin), memindahkan `stdin:` sejajar `argv:`, dan memakai `stdout_lines` untuk pencocokan `IMAGE_LOADED`/`IMAGE_MISSING`/`pong`.
- **Blocker:** none
- **Last State / Next Step:** Arsitektur relay Cikeas (`server01`) → Bali terverifikasi via `--syntax-check` dan uji eksekusi lokal. Siap diuji ke server via `ansible-playbook playbooks/ping_all.yml`.

## 2026-12-10 13:25 — Audit & hardening ansible-docker-dist (bug fix, atomic transfer, security)
- **Status:** done
- **Diubah:** `.gitignore`, `ansible.cfg`, `inventory/group_vars/all.yml`, `inventory/group_vars/source_server.yml.example`, `inventory/bali_ssh.cfg`, `inventory/establish_jump.sh`, `roles/01_pull_image/tasks/main.yml`, `roles/02_save_image/tasks/main.yml`, `roles/03_distribute_image/tasks/main.yml`, `roles/04_load_image/tasks/main.yml`, `playbooks/docker_distribute.yml`, `playbooks/bali_distribute.yml`, `playbooks/docker_pull.yml`, `playbooks/ping_all.yml`, `SYSTEM_MAP.md`, `readme.md` — memperbaiki bug logika substring (`EXISTS` in `NOT_EXISTS`, `LOADED` in `NOT_LOADED`), non-pipefail `docker save | gzip`, transfer non-atomik, shared-IP race condition di Bali, hardcoded secret/IP, serta sentralisasi variabel & tags.
- **Blocker:** none (eksekusi ke server produksi tidak dijalankan; validasi lokal via `--syntax-check`, `--list-hosts`, `--list-tasks`, smoke test Jinja/logic, dan secret grep; `WIKI_LLM_DIR` dan `OBSIDIAN_VAULT` belum diset).
- **Last State / Next Step:** Semua playbook dan role tervalidasi lokal. User perlu merotasi token GitLab PAT & password SSH yang sempat tercatat di git history, lalu uji koneksi dengan `ansible-playbook playbooks/ping_all.yml`.
