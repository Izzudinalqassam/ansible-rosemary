# SYSTEM_MAP.md

## Tujuan
Project Ansible read-only untuk mengaudit dan mendokumentasikan spesifikasi hardware & OS detail dari seluruh server (**Bare-Metal Server**, **Intel NUC / Mini PC**, maupun **VM**) ke 4 format laporan (`CSV`, `Markdown`, `HTML`, `JSON`).

## Entry Point
- `playbooks/check-spec.yml`:
  `hosts: all_servers` → `roles/collect_spec` → `roles/export_report`

## Alur Eksekusi
`ansible.cfg` + `inventory/hosts.ini` + `inventory/group_vars/all.yml`
→ `roles/collect_spec/tasks/main.yml` (jalankan `files/collect_hw_spec.py` di setiap server)
→ `set_fact: server_spec` (System/Serial, CPU, RAM per DIMM, Disk/Mounts, GPU, NIC)
→ `roles/export_report/tasks/main.yml` (agregasi fleet di control node → tulis `reports/server-specs-<ts>.{csv,md,html,json}`)

## Direktori Penting
- `inventory/`: `hosts.ini` & `group_vars/all.yml` (gitignored), beserta `*.example`.
- `roles/collect_spec/files/collect_hw_spec.py`: collector Python3 stdlib stand-alone (read-only).
- `roles/export_report/templates/`: template `server-specs.{csv,md,html}.j2`.
- `logs/`, `reports/`, `retry/`: runtime output (gitignored).
