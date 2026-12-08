# SYSTEM_MAP.md

## Tujuan
Project Ansible read-only untuk mengaudit dan mendokumentasikan spesifikasi hardware & OS detail dari seluruh server (**Bare-Metal**, **Intel NUC**, maupun **VM**) ke laporan **HTML interaktif** (`reports/server-specs-<ts>.html`) dengan tampilan mount storage ala `df -h` dan tombol **Export CSV** langsung dari browser.

## Entry Point
- `playbooks/check-spec.yml`:
  `hosts: all_servers` → `roles/collect_spec` → `roles/export_report`

## Alur Eksekusi
`ansible.cfg` + `inventory/hosts.ini` + `inventory/group_vars/all.yml`
→ `roles/collect_spec/tasks/main.yml` (jalankan `files/collect_hw_spec.py` di setiap server)
→ `set_fact: server_spec` (System/Serial + `server_type` 3 kelas, CPU, RAM per DIMM, Disk + `df -h` Mounts, GPU, NIC)
→ `roles/export_report/tasks/main.yml` (agregasi fleet + render CSV in-memory → tulis 1 file `reports/server-specs-<ts>.html`)

## Direktori Penting
- `inventory/`: `hosts.ini` & `group_vars/all.yml` (gitignored), beserta `*.example`.
- `roles/collect_spec/files/collect_hw_spec.py`: collector Python3 stdlib stand-alone (read-only).
- `roles/export_report/templates/`: `server-specs.html.j2` (shell utama + `{% include %}` ke `partials/{report.css,server-card.html.j2,server-table.html.j2,report.js}`) & `server-specs.csv.j2` (dirender in-memory ke dalam HTML untuk Export CSV).
- `logs/`, `reports/`, `retry/`: runtime output (gitignored).
