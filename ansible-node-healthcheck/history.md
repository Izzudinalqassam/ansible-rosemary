# History

## 2026-12-10 16:56 — Penamaan file report pakai jam selesai eksekusi (YYYY-MM-DD_HH-MM-SS)
- **Status:** done
- **Diubah:** `roles/check_master_streams/tasks/main.yml`, `roles/verify_restarted_nodes/tasks/main.yml`, `README.md`, `SYSTEM_MAP.md` — memindahkan pengambilan `report_finish_ts` ke akhir role tepat sebelum menyimpan report sehingga nama file (`check_YYYY-MM-DD_HH-MM-SS.txt` dan `healthcheck_YYYY-MM-DD_HH-MM-SS.txt`) mencerminkan jam selesai eksekusi yang mudah dibaca.
- **Blocker:** none
- **Last State / Next Step:** `--syntax-check` dan simulasi lokal untuk `check_nodes.yml` serta `check_and_restart.yml` terverifikasi membuat file bernama waktu selesai di `reports/2026-12-10/`.

## 2026-12-10 14:02 — Sanitasi username server ke placeholder example
- **Status:** done
- **Diubah:** `inventory/group_vars/all.yml.example`, `inventory/hosts.ini.example`, `README.md`, `history.md`, `history/2026-12-09_init-ansible-node-healthcheck.md` — mengganti username server asli pada file tracked menjadi placeholder `your_ssh_user` / `/home/your_ssh_user` (inventory lokal & `group_vars/all.yml` tetap memakai nilai asli).
- **Blocker:** none
- **Last State / Next Step:** Semua file tracked bersih dari username server asli.

## 2026-12-10 09:10 — Partisi folder harian otomatis untuk report (reports/YYYY-MM-DD/)
- **Status:** done
- **Diubah:** `roles/check_master_streams/tasks/main.yml`, `roles/verify_restarted_nodes/tasks/main.yml`, `README.md`, `SYSTEM_MAP.md` — buat folder tanggal harian (`reports/YYYY-MM-DD/`) secara otomatis saat `save_report=true` sebelum menulis `check-*.txt` dan `healthcheck-*.txt`, dengan satu sumber timestamp `run_timestamp` agar tidak skew di pergantian hari.
- **Blocker:** none
- **Last State / Next Step:** `--syntax-check`, `git check-ignore`, serta simulasi lokal `check_nodes.yml` dan `check_and_restart.yml` lulus dan membuat file di `reports/2026-12-10/`. Siap dipakai langsung di produksi.

## 2026-12-09 13:45 — Fix compose_base_dir & nama folder node untuk analytic08
- **Status:** done
- **Diubah:** `inventory/hosts.ini`, `inventory/hosts.ini.example`, `README.md` — set override per-host `compose_base_dir="/home/your_ssh_user"` dan `node_map="8:v4-node-8,18:v4-node-18"` khusus `analytic08` (berdasarkan hasil cek live bahwa folder compose `analytic08` berada di `/home/your_ssh_user`, bukan `/data/compose`).
- **Blocker:** none
- **Last State / Next Step:** `ansible-inventory --host analytic08` dan `--syntax-check` lulus. Siap diverifikasi ulang langsung ke `analytic08` dengan ad-hoc check.

## 2026-12-09 13:30 — Tambah opsi restart_method (down_up vs restart) & dokumentasi lengkap di README
- **Status:** done
- **Diubah:** `inventory/group_vars/{all.yml,all.yml.example}`, `roles/restart_down_nodes/{defaults,tasks}/main.yml`, `roles/verify_restarted_nodes/{defaults/main.yml,templates/summary_table.j2}`, `README.md`, `SYSTEM_MAP.md` — menambah parameter `restart_method` (`down_up` default atau `restart` untuk `docker-compose restart`), validasi assert, tampilan method di output/summary table, serta panduan perbandingan dan contoh CLI lengkap di `README.md`.
- **Blocker:** none
- **Last State / Next Step:** `--syntax-check` dan simulasi lokal untuk `restart_method=restart`, `restart_method=down_up`, serta validasi nilai invalid terverifikasi bersih. Catatan: `analytic08` (`10.200.168.48`) sebelumnya gagal SSH auth di environment user (`Permission denied`) dan perlu verifikasi credential lokal di `inventory/hosts.ini`.

## 2026-12-09 13:15 — Inisialisasi project ansible-node-healthcheck (check & selective auto-restart 26 node / 14 server)
- **Status:** done
- **Diubah:** `ansible.cfg`, `.gitignore`, `inventory/{hosts.ini,hosts.ini.example,group_vars/all.yml,group_vars/all.yml.example}`, `roles/{check_master_streams,restart_down_nodes,verify_restarted_nodes}/*`, `playbooks/{check_and_restart,check_nodes,ping_all}.yml`, `SYSTEM_MAP.md`, `README.md` — membangun otomasi 3 fase (healthcheck endpoint `:4004/streams/<id>` dari V4 Master, restart selektif hanya folder compose node yang DOWN di 13 analytic server, dan polling verifikasi ulang + tabel terminal rapi).
- **Blocker:** none
- **Last State / Next Step:** Semua playbook lulus `--syntax-check` dan simulasi end-to-end lokal (All-OK, 2 node DOWN -> RECOVERED, dry-run, still-down fail mode, dan check-only). Siap dijalankan langsung terhadap 14 server produksi dengan `ansible-playbook playbooks/ping_all.yml` lalu `ansible-playbook playbooks/check_and_restart.yml`.
