(function() {
  var data = JSON.parse(document.getElementById('reportData').textContent);
  var reportTs = data.report_ts || '';
  var allHosts = data.hosts || [];
  var hostByKey = {};
  var PAGE_SIZE = 20;
  var visibleLimit = PAGE_SIZE;
  var activeFilter = 'all';
  var viewMode = 'card';
  var selectedHosts = new Set();
  var allTermOpen = false;
  var isPrintPrepared = false;
  var origTitle = document.title;

  function esc(v) {
    return String(v == null ? '' : v)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  allHosts.forEach(function(item) {
    var a = item.audit;
    item._st = !a ? 'unreachable' : String(a.status || 'FAILED').toLowerCase();
    item._nt = !a ? 'unreachable' : (a.node_type === 'GPU' ? 'gpu' : 'cpu');
    item._search = (!a ? item.host + ' unreachable ssh sudo' : [
      item.host, a.hostname, a.os, a.kernel, a.node_type, a.gpu_models, a.docker_ver,
      a.docker_service_state, a.docker_root, a.compose_ver, a.driver_ver, a.hold_status,
      (a.failures || []).join(' ')
    ].join(' ')).toLowerCase();
    hostByKey[item.host] = item;
  });

  function buildTermHtml(a, host) {
    return '<div class="term-grid">' + (a.evidence || []).map(function(ev) {
      var rc = parseInt(ev.rc || 0, 10) || 0;
      return '<div class="term-window"><div class="term-bar"><div><span class="term-dots"><span class="term-dot td-r"></span><span class="term-dot td-y"></span><span class="term-dot td-g"></span></span>' +
        '<span class="term-title">' + esc(ev.title) + '</span><span> &bull; ' + esc(a.hostname) + ' (' + esc(host) + ') &bull; ' + esc(a.audit_time || reportTs) + '</span></div>' +
        '<span class="term-rc ' + (rc === 0 ? 'ok' : 'err') + '">exit ' + rc + '</span></div>' +
        '<pre class="term-body"><span class="t-prompt">root@' + esc(a.hostname) + ':~#</span> <span class="t-cmd">' + esc(ev.cmd) + '</span>\n' + esc(ev.output) + '</pre></div>';
    }).join('') + '</div>';
  }

  function hydrateDetails(det) {
    var box = det.querySelector('.lazy-box');
    if (!box || box.getAttribute('data-done') === '1') return;
    var item = hostByKey[det.getAttribute('data-host')];
    if (!item || !item.audit) return;
    box.innerHTML = buildTermHtml(item.audit, item.host);
    box.setAttribute('data-done', '1');
  }

  function tile(title, pillCls, pillTxt, val, meta, isFail) {
    return '<div class="tile' + (isFail ? ' is-fail' : '') + '"><div class="tile-top"><span class="tile-k">' + title +
      '</span><span class="pill ' + pillCls + '">' + pillTxt + '</span></div><div class="tile-v">' + val +
      '</div><div class="tile-m">' + meta + '</div></div>';
  }

  function renderCard(item) {
    var h = item.host, picked = selectedHosts.has(h) ? ' is-picked' : '', chk = selectedHosts.has(h) ? ' checked' : '';
    if (!item.audit) {
      return '<article class="card' + picked + '" data-host="' + esc(h) + '" data-status="unreachable"><div class="card-head"><div class="title-block">' +
        '<input type="checkbox" class="host-pick no-print" data-host="' + esc(h) + '"' + chk + ' aria-label="Pilih ' + esc(h) + '">' +
        '<span class="host-title">' + esc(h) + '</span><span class="ip-pill">' + esc(h) + '</span>' +
        '<div class="os-line">Host tidak dapat diakses saat audit dependencies</div></div>' +
        '<div class="badges"><button type="button" class="btn-mini no-print" data-print-host="' + esc(h) + '" data-print-name="' + esc(h) + '">PDF</button>' +
        '<span class="badge b-warn">UNREACHABLE</span></div></div>' +
        '<div class="callout callout-warn"><strong>SSH / sudo gagal diakses.</strong> Cek koneksi jaringan, user SSH, atau password sudo pada <code>inventory/hosts.ini</code> dan <code>inventory/group_vars/all.yml</code>, lalu jalankan ulang: ' +
        '<code>ansible-playbook playbooks/verify-dependencies.yml --limit ' + esc(h) + '</code></div></article>';
    }
    var a = item.audit, st = item._st, nt = item._nt;
    var failBox = (a.failures || []).length ? '<div class="callout callout-bad"><strong>Verifikasi Gagal (' + a.failures.length + ' item bermasalah):</strong><ul>' +
      a.failures.map(function(f) { return '<li>' + esc(f) + '</li>'; }).join('') +
      '</ul><div>Perbaiki dengan: <code>ansible-playbook playbooks/install-dependencies.yml --limit ' + esc(h) + '</code> lalu <code>ansible-playbook playbooks/verify-dependencies.yml --limit ' + esc(h) + '</code></div></div>' : '';
    var drvCls = a.driver_status === 'ok' ? 'p-pass' : (a.driver_status === 'skip' ? 'p-skip' : 'p-fail');
    var drvVal = a.driver_status === 'skip' ? 'Skip (CPU-only)' : (a.driver_status === 'ok' ? esc(a.driver_ver) : 'nvidia-smi error');
    var holdCls = a.hold_status === 'held' ? 'p-pass' : ((a.hold_status === 'skip' || a.hold_status === 'disabled') ? 'p-skip' : 'p-fail');
    var holdTxt = a.hold_status === 'held' ? 'PASS' : ((a.hold_status === 'skip' || a.hold_status === 'disabled') ? 'SKIP' : 'FAIL');
    var rtCls = a.runtime_status === 'ok' ? 'p-pass' : (a.runtime_status === 'skip' ? 'p-skip' : 'p-fail');
    var rtVal = a.runtime_status === 'skip' ? 'Skip (CPU-only)' : (a.runtime_status === 'ok' ? 'Terdaftar di Docker' : 'Tidak terdaftar');
    var evList = a.evidence || [];
    var termDet = evList.length ? '<details class="term-evidence" data-host="' + esc(h) + '"' + (allTermOpen ? ' open' : '') + '>' +
      '<summary>Bukti Terminal / Command Snapshot (Dokumentasi PDF &mdash; ' + evList.length + ' Perintah)</summary><div class="lazy-box">' + (allTermOpen ? buildTermHtml(a, h) : '') + '</div></details>' : '';
    return '<article class="card' + picked + '" data-host="' + esc(h) + '" data-status="' + st + '">' +
      '<div class="card-head"><div class="title-block">' +
        '<input type="checkbox" class="host-pick no-print" data-host="' + esc(h) + '"' + chk + ' aria-label="Pilih ' + esc(a.hostname) + ' (' + esc(h) + ')">' +
        '<span class="host-title">' + esc(a.hostname) + '</span><span class="ip-pill">' + esc(h) + '</span>' +
        '<div class="os-line">' + esc(a.os) + ' &bull; Kernel ' + esc(a.kernel) + ' &bull; expect_gpu=' + esc(a.expect_gpu_mode) + '</div></div>' +
        '<div class="badges"><button type="button" class="btn-mini no-print" data-print-host="' + esc(h) + '" data-print-name="' + esc(a.hostname) + '" title="Export PDF khusus server ini">PDF</button>' +
        (nt === 'gpu' ? '<span class="badge b-gpu">GPU &bull; ' + esc(a.gpu_count) + ' Unit</span>' : '<span class="badge b-cpu">CPU-only</span>') +
        (a.driver_auto_rebooted ? '<span class="badge b-teal">Auto-Rebooted (NVML)</span>' : '') +
        '<span class="badge ' + (st === 'ok' ? 'b-ok' : 'b-bad') + '">' + esc(a.status) + '</span></div></div>' + failBox +
      '<div class="checks-grid">' +
        tile('Python3', a.python3_ok ? 'p-pass' : 'p-fail', a.python3_ok ? 'PASS' : 'FAIL', a.python3_ok ? esc(a.python3_ver) : 'Tidak ditemukan', 'Required oleh Ansible &amp; tooling', !a.python3_ok) +
        tile('Docker Engine', a.docker_ok ? 'p-pass' : 'p-fail', a.docker_ok ? 'PASS' : 'FAIL', a.docker_ok ? esc(a.docker_ver) : 'Tidak terinstall', 'Container runtime', !a.docker_ok) +
        tile('Docker Service', a.docker_service_ok ? 'p-pass' : 'p-fail', a.docker_service_ok ? 'PASS' : 'FAIL', esc(a.docker_service_state), 'systemctl is-active docker', !a.docker_service_ok) +
        tile('Docker Data-Root', 'p-info', 'PATH', '<span class="mono">' + esc(a.docker_root) + '</span>', 'Lokasi storage image &amp; container', false) +
        tile('docker-compose', a.compose_ok ? 'p-pass' : 'p-fail', a.compose_ok ? 'PASS' : 'FAIL', esc(a.compose_ver), 'Expected: ' + esc(a.compose_expected), !a.compose_ok) +
        tile('NVIDIA Driver', drvCls, esc(String(a.driver_status).toUpperCase()), drvVal, a.driver_status !== 'fail' ? esc(a.gpu_models) : esc(a.driver_error), a.driver_status === 'fail') +
        tile('NVIDIA Hold', holdCls, holdTxt, esc(a.hold_status), a.hold_detail !== '-' ? esc(a.hold_detail) : 'Proteksi auto-update apt', a.hold_status === 'not-held') +
        tile('NVIDIA Runtime', rtCls, esc(String(a.runtime_status).toUpperCase()), rtVal, 'nvidia-container-toolkit', a.runtime_status === 'fail') +
      '</div>' + termDet + '</article>';
  }

  function renderTableRow(item) {
    var h = item.host, chk = selectedHosts.has(h) ? ' checked' : '';
    if (!item.audit) {
      return '<tr><td class="no-print"><input type="checkbox" class="host-pick" data-host="' + esc(h) + '"' + chk + '></td>' +
        '<td class="mono"><strong>' + esc(h) + '</strong><div>-</div></td><td>-</td><td><span class="badge b-warn">UNREACHABLE</span></td>' +
        '<td>-</td><td>-</td><td>-</td><td>-</td><td>-</td><td>-</td><td>-</td><td>-</td><td>SSH / sudo gagal diakses</td>' +
        '<td class="no-print"><button type="button" class="btn-mini" data-print-host="' + esc(h) + '" data-print-name="' + esc(h) + '">PDF</button></td></tr>';
    }
    var a = item.audit, st = item._st, nt = item._nt;
    var drvCls = a.driver_status === 'ok' ? 'p-pass' : (a.driver_status === 'skip' ? 'p-skip' : 'p-fail');
    var holdCls = a.hold_status === 'held' ? 'p-pass' : ((a.hold_status === 'skip' || a.hold_status === 'disabled') ? 'p-skip' : 'p-fail');
    var rtCls = a.runtime_status === 'ok' ? 'p-pass' : (a.runtime_status === 'skip' ? 'p-skip' : 'p-fail');
    return '<tr><td class="no-print"><input type="checkbox" class="host-pick" data-host="' + esc(h) + '"' + chk + '></td>' +
      '<td class="mono"><strong>' + esc(h) + '</strong><div>' + esc(a.hostname) + '</div></td>' +
      '<td><span class="badge ' + (nt === 'gpu' ? 'b-gpu' : 'b-cpu') + '">' + esc(a.node_type) + (nt === 'gpu' ? ' (' + esc(a.gpu_count) + ')' : '') + '</span></td>' +
      '<td><span class="badge ' + (st === 'ok' ? 'b-ok' : 'b-bad') + '">' + esc(a.status) + '</span></td>' +
      '<td><span class="pill ' + (a.python3_ok ? 'p-pass' : 'p-fail') + '">' + (a.python3_ok ? 'PASS' : 'FAIL') + '</span></td>' +
      '<td><span class="pill ' + (a.docker_ok ? 'p-pass' : 'p-fail') + '">' + (a.docker_ok ? 'PASS' : 'FAIL') + '</span><div class="mono">' + esc(a.docker_ver) + '</div></td>' +
      '<td><span class="pill ' + (a.docker_service_ok ? 'p-pass' : 'p-fail') + '">' + esc(a.docker_service_state) + '</span></td>' +
      '<td class="mono">' + esc(a.docker_root) + '</td>' +
      '<td><span class="pill ' + (a.compose_ok ? 'p-pass' : 'p-fail') + '">' + (a.compose_ok ? 'PASS' : 'FAIL') + '</span><div class="mono">' + esc(a.compose_ver) + '</div></td>' +
      '<td><span class="pill ' + drvCls + '">' + (a.driver_status === 'ok' ? esc(a.driver_ver) : esc(String(a.driver_status).toUpperCase())) + '</span></td>' +
      '<td><span class="pill ' + holdCls + '">' + esc(a.hold_status) + '</span></td>' +
      '<td><span class="pill ' + rtCls + '">' + esc(String(a.runtime_status).toUpperCase()) + '</span></td>' +
      '<td>' + ((a.failures || []).length ? esc(a.failures.join('; ')) : '-') + '</td>' +
      '<td class="no-print"><button type="button" class="btn-mini" data-print-host="' + esc(h) + '" data-print-name="' + esc(a.hostname) + '">PDF</button></td></tr>';
  }

  function getFiltered() {
    var q = (document.getElementById('searchBox').value || '').toLowerCase().trim();
    return allHosts.filter(function(item) {
      var okFilter = activeFilter === 'all' || (activeFilter === 'ok' && item._st === 'ok') ||
        (activeFilter === 'failed' && item._st === 'failed') || (activeFilter === 'unreachable' && item._st === 'unreachable') ||
        (activeFilter === 'gpu' && item._nt === 'gpu') || (activeFilter === 'cpu' && item._nt === 'cpu');
      return okFilter && (!q || item._search.indexOf(q) !== -1);
    });
  }

  function renderView(forceCards) {
    var list = getFiltered(), grid = document.getElementById('hostGrid'), wrap = document.getElementById('hostTableWrap');
    var slice = list.slice(0, visibleLimit), useCards = forceCards || viewMode === 'card';
    if (useCards) {
      grid.innerHTML = slice.map(renderCard).join('');
      wrap.innerHTML = '';
      grid.classList.remove('hidden');
      wrap.classList.remove('active');
    } else {
      grid.innerHTML = '';
      wrap.innerHTML = '<table class="fleet-table"><thead><tr><th class="no-print">Pilih</th><th>Host / Hostname</th><th>Tipe</th><th>Status</th>' +
        '<th>Python3</th><th>Docker</th><th>Service</th><th>Data-Root</th><th>Compose</th><th>NVIDIA Driver</th><th>Hold</th><th>Runtime</th>' +
        '<th>Catatan / Failure</th><th class="no-print">Aksi</th></tr></thead><tbody>' + slice.map(renderTableRow).join('') + '</tbody></table>';
      grid.classList.add('hidden');
      wrap.classList.add('active');
    }
    var sel = selectedHosts.size > 0 ? ' • ' + selectedHosts.size + ' dipilih' : '';
    document.getElementById('matchCount').textContent = 'Menampilkan ' + list.length + ' dari ' + allHosts.length + ' server' + sel;
    document.getElementById('printPdfBtn').textContent = selectedHosts.size > 0 ? 'Export PDF (' + selectedHosts.size + ' dipilih)' : 'Export PDF (Print)';
    document.getElementById('dlFilteredCsvBtn').textContent = selectedHosts.size > 0 ? 'Export CSV (' + selectedHosts.size + ' dipilih)' : 'Export CSV (' + list.length + ')';
    document.getElementById('clearSelectBtn').style.display = selectedHosts.size > 0 ? '' : 'none';
    document.getElementById('emptyState').classList.toggle('show', list.length === 0);
    var lmWrap = document.getElementById('loadMoreWrap');
    if (list.length > visibleLimit) {
      document.getElementById('loadMoreBtn').textContent = 'Tampilkan 20 Berikutnya (sisa ' + (list.length - visibleLimit) + ')';
      lmWrap.classList.add('show');
    } else {
      lmWrap.classList.remove('show');
    }
  }

  function csvCell(v) { return '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"'; }
  function buildCsv(items) {
    var hdr = 'host,hostname,status,node_type,gpu_count,gpu_models,python3,docker,docker_service,docker_root,docker_compose,nvidia_driver,nvidia_hold,nvidia_runtime,auto_rebooted,failures';
    return [hdr].concat(items.map(function(item) {
      if (!item.audit) return csvCell(item.host) + ',-,"UNREACHABLE","-",0,"-","-","-","-","-","-","-","-","-","no","tidak bisa diverifikasi (SSH/sudo gagal)"';
      var a = item.audit, drv = a.driver_status === 'skip' ? 'skip' : (a.driver_status === 'ok' ? a.driver_ver : 'FAIL: ' + a.driver_error);
      return [
        csvCell(item.host), csvCell(a.hostname), csvCell(a.status), csvCell(a.node_type), a.gpu_count || 0, csvCell(a.gpu_models),
        csvCell(a.python3_ok ? a.python3_ver : 'MISSING'), csvCell(a.docker_ok ? a.docker_ver : 'MISSING'), csvCell(a.docker_service_state),
        csvCell(a.docker_root), csvCell(a.compose_ver + (a.compose_ok ? ' [OK]' : ' [MISMATCH/MISSING]')), csvCell(drv),
        csvCell(a.hold_status), csvCell(a.runtime_status), csvCell(a.driver_auto_rebooted ? 'yes' : 'no'), csvCell((a.failures || []).join('; '))
      ].join(',');
    })).join('\r\n') + '\r\n';
  }

  function downloadCsv(items, suffix) {
    var blob = new Blob(['\uFEFF' + buildCsv(items)], { type: 'text/csv;charset=utf-8;' });
    var url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = 'deps-audit-' + reportTs + suffix + '.csv';
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(function() { URL.revokeObjectURL(url); }, 1000);
  }

  function prepareForPrint(singleHost, singleName) {
    if (isPrintPrepared) return;
    isPrintPrepared = true;
    var targets = singleHost ? [hostByKey[singleHost]].filter(Boolean) :
      (selectedHosts.size > 0 ? allHosts.filter(function(x) { return selectedHosts.has(x.host); }) : getFiltered());
    document.body.classList.toggle('print-subset', targets.length > 0 && targets.length < allHosts.length);
    if (targets.length === 1) document.title = 'Deps-' + (singleName || targets[0].host).replace(/[^a-zA-Z0-9._-]+/g, '-') + '-' + reportTs;
    var grid = document.getElementById('hostGrid');
    grid.innerHTML = targets.map(renderCard).join('');
    grid.classList.remove('hidden');
    document.getElementById('hostTableWrap').classList.remove('active');
    grid.querySelectorAll('details').forEach(function(d) { hydrateDetails(d); d.open = true; });
  }

  function restoreAfterPrint() {
    if (!isPrintPrepared) return;
    document.title = origTitle;
    document.body.classList.remove('print-subset');
    isPrintPrepared = false;
    renderView(false);
  }

  document.addEventListener('toggle', function(e) {
    if (e.target && e.target.tagName === 'DETAILS' && e.target.open) hydrateDetails(e.target);
  }, true);

  document.addEventListener('change', function(e) {
    if (!e.target.classList.contains('host-pick')) return;
    var h = e.target.getAttribute('data-host');
    if (e.target.checked) selectedHosts.add(h); else selectedHosts.delete(h);
    renderView(false);
  });

  document.addEventListener('click', function(e) {
    var pBtn = e.target.closest('[data-print-host]');
    if (pBtn) { prepareForPrint(pBtn.getAttribute('data-print-host'), pBtn.getAttribute('data-print-name')); window.print(); return; }
    var fBtn = e.target.closest('.fbtn');
    if (fBtn) {
      activeFilter = fBtn.getAttribute('data-filter'); visibleLimit = PAGE_SIZE;
      document.querySelectorAll('.fbtn').forEach(function(x) { x.classList.toggle('active', x === fBtn); });
      renderView(false); return;
    }
    var kpi = e.target.closest('.kpi.is-click');
    if (kpi) {
      activeFilter = kpi.getAttribute('data-jump'); visibleLimit = PAGE_SIZE;
      document.querySelectorAll('.fbtn').forEach(function(x) { x.classList.toggle('active', x.getAttribute('data-filter') === activeFilter); });
      renderView(false);
    }
  });

  document.getElementById('searchBox').addEventListener('input', function() { visibleLimit = PAGE_SIZE; renderView(false); });
  document.getElementById('selectVisibleBtn').addEventListener('click', function() { getFiltered().forEach(function(x) { selectedHosts.add(x.host); }); renderView(false); });
  document.getElementById('clearSelectBtn').addEventListener('click', function() { selectedHosts.clear(); renderView(false); });
  document.getElementById('viewCardBtn').addEventListener('click', function() { viewMode = 'card'; this.classList.add('active'); document.getElementById('viewTableBtn').classList.remove('active'); renderView(false); });
  document.getElementById('viewTableBtn').addEventListener('click', function() { viewMode = 'table'; this.classList.add('active'); document.getElementById('viewCardBtn').classList.remove('active'); renderView(false); });
  document.getElementById('toggleTermBtn').addEventListener('click', function() {
    allTermOpen = !allTermOpen;
    this.textContent = allTermOpen ? 'Tutup Bukti Terminal' : 'Buka Bukti Terminal';
    document.querySelectorAll('.term-evidence').forEach(function(d) { if (allTermOpen) hydrateDetails(d); d.open = allTermOpen; });
  });
  document.getElementById('loadMoreBtn').addEventListener('click', function() { visibleLimit += PAGE_SIZE; renderView(false); });
  document.getElementById('loadAllBtn').addEventListener('click', function() { visibleLimit = allHosts.length; renderView(false); });
  document.getElementById('dlFilteredCsvBtn').addEventListener('click', function() {
    var list = selectedHosts.size > 0 ? allHosts.filter(function(x) { return selectedHosts.has(x.host); }) : getFiltered();
    downloadCsv(list, selectedHosts.size > 0 ? '-selected' : (list.length === allHosts.length ? '' : '-filtered'));
  });
  document.getElementById('dlAllCsvBtn').addEventListener('click', function() { downloadCsv(allHosts, '-all'); });
  document.getElementById('printPdfBtn').addEventListener('click', function() { prepareForPrint(null, null); window.print(); });
  window.addEventListener('beforeprint', function() { prepareForPrint(null, null); });
  window.addEventListener('afterprint', restoreAfterPrint);

  renderView(false);
})();
