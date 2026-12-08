# History

## 2026-12-08 10:26 — Upgrade report HTML-only, 3 kategori server (Bare-Metal/Intel NUC/VM), df -h mounts, & Export CSV
- **Status:** done
- **Diubah:** `roles/collect_spec/files/collect_hw_spec.py`, `roles/export_report/tasks/main.yml`, `roles/export_report/templates/{server-specs.html.j2,server-specs.csv.j2}`, `SYSTEM_MAP.md`, `README.md` (hapus `server-specs.md.j2`) — tambah `server_type` 3 kelas (`Bare-Metal`, `Intel NUC`, `VM` + DMI hypervisor fallback), format mount ala `df -h` (`size_h`, `used_h`, `avail_h`, `use_pct_num`), ubah output disk ke 1 file `.html` saja dengan UI Card/Table view, panel `df -h` + progress bar langsung terlihat di tiap card, serta tombol Export CSV (filtered & all) di browser.
- **Blocker:** none
- **Last State / Next Step:** Lulus `--syntax-check`, test end-to-end `ansible-playbook` lokal (terbentuk hanya 1 file `.html`, `failed=0`), dan render test 4-host (`Bare-Metal`, `Intel NUC`, `VM`, `UNREACHABLE`, `df -h` & CSV 25 kolom). Siap dijalankan user ke fleet `192.168.103.88` dst.

## 2026-12-07 19:28 — Fix type str round(1) pada export_report
- **Status:** done
- **Diubah:** `roles/export_report/templates/{server-specs.md.j2,server-specs.html.j2}`, `roles/export_report/tasks/main.yml` — tambahkan `| float` sebelum `| round(1)` pada `fleet_total_ram_gb` dan `fleet_total_disk_gb` (karena `set_fact` Ansible menyimpan hasil template sebagai `str`).
- **Blocker:** none
- **Last State / Next Step:** End-to-end run `ansible-playbook playbooks/check-spec.yml` di `localhost` lulus 100% (`ok=11 failed=0`, 4 file report CSV/MD/HTML/JSON terbentuk bersih). Siap dijalankan ulang ke `192.168.103.88` dan seluruh fleet.

## 2026-12-07 19:10 — Inisialisasi project check-spec-server (Audit Hardware Fleet)
- **Status:** done
- **Diubah:** `ansible.cfg`, `.gitignore`, `SYSTEM_MAP.md`, `README.md`, `inventory/{hosts.ini,group_vars/all.yml}.example`, `playbooks/check-spec.yml`, `roles/collect_spec/{files/collect_hw_spec.py,tasks/main.yml}`, `roles/export_report/{tasks/main.yml,templates/server-specs.{csv,md,html}.j2}` — bangun playbook audit hardware read-only (System/Board Serial, CPU, RAM per DIMM/merk, Storage/Disk serial, GPU NVIDIA/Intel iGPU/BMC, NIC) dengan export otomatis ke 4 format (`CSV`, `Markdown`, `HTML`, `JSON`).
- **Blocker:** none
- **Last State / Next Step:** Playbook lulus `--syntax-check` & `--list-tasks`, script collector `collect_hw_spec.py` diuji langsung di mesin lokal, dan render 4 format report tervalidasi pada campuran data lokal + mock Bare-Metal Dell R740 + mock Intel NUC + unreachable host. Siap diisi IP & credential di `inventory/` untuk audit ke server target.
