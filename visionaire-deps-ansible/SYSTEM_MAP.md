# SYSTEM_MAP.md

## Tujuan
Project Ansible untuk provisioning server VisionAIre di Ubuntu 22.04+: set timezone, instalasi dependencies (NVIDIA Driver, Docker, NVIDIA Container Toolkit, `docker-compose`), verifikasi dependencies + laporan HTML audit fleet, serta inisialisasi folder & service compose.

## Entry Points (`playbooks/`)
- `playbooks/set-timezone.yml`: set timezone (`Asia/Jakarta`).
- `playbooks/install-dependencies.yml`: install GPU driver, Docker, `nvidia-container-toolkit`, `docker-compose`, auto-hold NVIDIA (`serial` batch rollout).
- `playbooks/verify-dependencies.yml`: `hosts: visionaire_servers` -> `roles/verify_deps` (meta: `roles/gpu_facts`) -> audit tiap server + tulis `reports/deps-audit-<ts>.html`.
- `playbooks/init-folders.yml`: buat folder deployment root (`/data/deployments` atau `/deployments`), Docker network & volume.
- `playbooks/init-services.yml`: copy `compose-examples/` (gitignored) & replace IP otomatis per host.
- `playbooks/full-deploy.yml`: gabungkan `install-dependencies` -> `set-timezone` -> `verify-dependencies` -> `init-folders` -> `init-services`.

## Alur `verify-dependencies.yml`
`inventory/{hosts.ini,group_vars/all.yml}`
-> `roles/gpu_facts` (deteksi sysfs `0x10de`, set `has_nvidia_gpu` & `node_type`)
-> `roles/verify_deps/tasks/main.yml` (cek `nvidia-smi` + auto-reboot NVML mismatch -> cek Python3, Docker, service, data-root, `docker-compose`, runtime -> auto-hold NVIDIA -> `verify_audit`)
-> control node `templates/deps-audit.csv.j2` (in-memory) + `templates/deps-audit.html.j2` -> `reports/deps-audit-<ts>.html`

## Direktori Penting
- `inventory/`: `hosts.ini` & `group_vars/all.yml` (gitignored), plus `*.example`.
- `roles/verify_deps/templates/`: `deps-audit.html.j2` (shell data-driven JSON `#reportData` + `{% include %}` ke `partials/{report.css,report.js}` untuk client-side lazy render Card/Table/PDF/CSV).
- `compose-examples/`: template privat compose (gitignored).
- `logs/`, `reports/`, `retry/`: output runtime Ansible (gitignored).
