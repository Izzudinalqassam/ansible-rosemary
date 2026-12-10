---
date: 2026-12-10
project: ansible-alqa
tags: [devlog, ansible, security]
status: done
---
# Sanitasi Username Server di Seluruh File Tracked ansible-alqa

## Tujuan
Menghapus/mengganti seluruh username server asli di file git-tracked `ansible-alqa` menjadi placeholder example (`your_ssh_user`, `your_registry_user`) tanpa memutus eksekusi lokal.

## Perubahan
- `ansible-compose-update/ansible.cfg`, `ansible-docker-image-cleanup/ansible.cfg`, `ansible-docker-dist/ansible.cfg`: Mengomentari `remote_user` agar memakai `ansible_user` dari `inventory/hosts.ini` (gitignored).
- `ansible-docker-dist/`: Mengganti username server & registry pada `inventory/group_vars/all.yml` (`DOCKER_REGISTRY_USER` fallback `your_registry_user`), `inventory/bali_ssh.cfg`, `inventory/establish_jump.sh`, dan `readme.md`, serta mengubah link absolut di `SYSTEM_MAP.md` menjadi path relatif.
- `ansible-node-healthcheck/`: Mengganti username asli & path home pada `inventory/group_vars/all.yml.example`, `inventory/hosts.ini.example`, `README.md`, `history.md`, dan `history/2026-12-09_init-ansible-node-healthcheck.md`.

## Command penting
```bash
git grep -inE "<REDACTED_SSH_USER>|<REDACTED_REGISTRY_USER>" -- .
```

## Verifikasi
- `git grep` mengonfirmasi 0 temuan username asli di file tracked.
- `ansible-inventory` pada `ansible-compose-update`, `ansible-docker-image-cleanup`, `ansible-docker-dist`, dan `ansible-node-healthcheck` tetap me-resolve `ansible_user` lokal.

## Rollback
```bash
git checkout -- .
```

## Catatan / TODO
- Jalankan ulang playbook seperti biasa karena `inventory/hosts.ini` & `group_vars/*.yml` lokal tetap utuh.
