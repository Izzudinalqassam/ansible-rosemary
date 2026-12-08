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

  function barCls(pct) { return pct >= 85 ? 'is-bad' : (pct >= 70 ? 'is-warn' : ''); }

  function classify(item) {
    if (item.status !== 'OK' || !item.spec) return { dtype: 'unreachable', stype: 'UNREACHABLE', bcls: 'b-bad', gpu: false };
    var st = (item.spec.system && item.spec.system.server_type) || 'Bare-Metal';
    var dt = st === 'Intel NUC' ? 'minipc' : (st === 'VM' ? 'vm' : 'baremetal');
    var bc = dt === 'minipc' ? 'b-nuc' : (dt === 'vm' ? 'b-vm' : 'b-bm');
    return { dtype: dt, stype: st, bcls: bc, gpu: ((item.spec.gpu && item.spec.gpu.discrete_count) || 0) > 0 };
  }

  allHosts.forEach(function(item) {
    item._cls = classify(item);
    var s = item.spec;
    item._search = (!s ? item.host + ' unreachable ssh sudo' : [
      item.host, s.system.hostname, s.system.os_pretty, s.system.server_type, s.system.form_factor,
      s.system.manufacturer, s.system.product_name, s.system.serial_number, s.system.baseboard_serial,
      s.cpu.model, s.memory.brands_summary, s.storage.disks_summary, s.storage.mounts_summary,
      s.gpu.gpu_summary, s.network.primary_ips
    ].join(' ')).toLowerCase();
    hostByKey[item.host] = item;
  });

  function renderHtop(s, host) {
    var ht = s.htop;
    if (!ht) return '';
    var cores = (ht.cores || []).slice(0, 32).map(function(c) {
      return '<div class="htop-row"><span class="htop-lbl">' + c.id + '</span>' +
        '<div class="htop-track"><div class="htop-seg hs-u" style="width:' + Number(c.user_pct || 0) + '%"></div>' +
        '<div class="htop-seg hs-s" style="width:' + Number(c.sys_pct || 0) + '%"></div>' +
        '<div class="htop-seg hs-w" style="width:' + Number(c.iowait_pct || 0) + '%"></div></div>' +
        '<span class="htop-pct">' + Number(c.total_pct || 0).toFixed(1) + '%</span></div>';
    }).join('');
    var extraCores = (ht.cores || []).length > 32 ? '<div style="color:#94a3b8;margin-bottom:6px;">... +' + (ht.cores.length - 32) + ' CPU thread lainnya</div>' : '';
    var procs = (ht.processes || []).length ? '<div class="htop-procs-wrap"><table class="htop-procs"><thead><tr>' +
      '<th class="r">PID</th><th>USER</th><th class="r">PRI</th><th class="r">NI</th><th class="r">VIRT</th><th class="r">RES</th>' +
      '<th>S</th><th class="r">CPU%</th><th class="r">MEM%</th><th class="r">TIME+</th><th>Command</th></tr></thead><tbody>' +
      ht.processes.map(function(p) {
        return '<tr><td class="r">' + esc(p.pid) + '</td><td>' + esc(p.user) + '</td><td class="r">' + esc(p.pri) +
          '</td><td class="r">' + esc(p.ni) + '</td><td class="r">' + esc(p.virt) + '</td><td class="r">' + esc(p.res) +
          '</td><td>' + esc(p.state) + '</td><td class="r">' + esc(p.cpu_pct) + '</td><td class="r">' + esc(p.mem_pct) +
          '</td><td class="r">' + esc(p.time) + '</td><td class="cmd">' + esc(p.cmd) + '</td></tr>';
      }).join('') + '</tbody></table></div>' : '';
    return '<div class="htop-window"><div class="term-bar"><div><span class="term-dots"><span class="term-dot td-r"></span><span class="term-dot td-y"></span><span class="term-dot td-g"></span></span>' +
      '<span class="term-title">htop &mdash; Live CPU, RAM &amp; Top Processes</span><span> &bull; root@' + esc(s.system.hostname) + ' (' + esc(host) + ') &bull; ' + esc(s.collected_at || reportTs) + '</span></div>' +
      '<span class="term-rc ok">CPU ' + esc(s.cpu.usage_pct || 0) + '% &bull; RAM ' + esc(s.memory.usage_pct || 0) + '%</span></div>' +
      '<div class="htop-body">' + (cores ? '<div class="htop-cores">' + cores + '</div>' + extraCores : '') +
      '<div class="htop-meta"><div>' +
        '<div class="htop-row" style="margin-bottom:4px;"><span class="htop-lbl">Mem</span><div class="htop-track">' +
          '<div class="htop-seg hs-u" style="width:' + Number(ht.mem_used_pct || 0) + '%"></div>' +
          '<div class="htop-seg hs-b" style="width:' + Number(ht.mem_buf_pct || 0) + '%"></div>' +
          '<div class="htop-seg hs-c" style="width:' + Number(ht.mem_cache_pct || 0) + '%"></div></div>' +
          '<span class="htop-mval">' + esc(ht.mem_used_gb) + 'G/' + esc(ht.mem_total_gb) + 'G</span></div>' +
        '<div class="htop-row"><span class="htop-lbl">Swp</span><div class="htop-track">' +
          '<div class="htop-seg hs-s" style="width:' + Number(ht.swap_pct || 0) + '%"></div></div>' +
          '<span class="htop-mval">' + esc(ht.swap_used_gb) + 'G/' + esc(ht.swap_total_gb) + 'G</span></div></div>' +
        '<div class="htop-stat"><span><strong>Tasks:</strong> ' + esc(ht.tasks_total) + ', ' + esc(ht.tasks_running) + ' running</span>' +
          '<span><strong>Load average:</strong> ' + esc(ht.load_avg) + '</span><span><strong>Uptime:</strong> ' + esc(ht.uptime) + '</span></div></div>' +
      procs + '</div><div class="htop-legend"><div class="htop-lg-items">' +
      '<span><span class="htop-lg-dot hs-u"></span>User / Used</span><span><span class="htop-lg-dot hs-s"></span>Kernel / Swap</span>' +
      '<span><span class="htop-lg-dot hs-w"></span>I/O Wait</span><span><span class="htop-lg-dot hs-b"></span>Buffers</span><span><span class="htop-lg-dot hs-c"></span>Cache</span>' +
      '</div><span>Read-only snapshot (htop style)</span></div></div>';
  }

  function renderStorage(s) {
    var chips = (s.storage.disks || []).map(function(d) {
      return '<span class="disk-chip">/dev/' + esc(d.name) + ' &bull; ' + esc(d.media_type) + ' &bull; ' + esc(d.size_gb) + ' GB &bull; ' + esc(d.model) + '</span>';
    }).join('');
    var mounts = (s.storage.mounts || []).length ? '<table class="df-table"><thead><tr><th>Mountpoint</th><th>Filesystem</th><th>Type</th>' +
      '<th class="num">Size</th><th class="num">Used</th><th class="num">Avail</th><th class="pct-cell">Use%</th></tr></thead><tbody>' +
      s.storage.mounts.map(function(m) {
        var pv = parseInt(m.use_pct_num || 0, 10) || 0;
        return '<tr><td class="mono"><strong>' + esc(m.mountpoint) + '</strong></td><td class="mono">' + esc(m.device) + '</td><td class="mono">' + esc(m.fstype) +
          '</td><td class="num">' + esc(m.size_h || (m.size_gb + 'G')) + '</td><td class="num">' + esc(m.used_h || (m.used_gb + 'G')) +
          '</td><td class="num">' + esc(m.avail_h || (m.avail_gb + 'G')) + '</td><td class="pct-cell"><div class="pct-row"><div class="bar-track"><div class="bar-fill ' +
          barCls(pv) + '" style="width:' + pv + '%"></div></div><span class="mono">' + esc(m.use_pct) + '</span></div></td></tr>';
      }).join('') + '</tbody></table>' : '<div class="mono" style="color:var(--muted);">Tidak ada mount filesystem (/dev/*) terdeteksi.</div>';
    return '<div class="storage-box"><div class="storage-head"><span class="storage-title">Storage &amp; Filesystem Mounts (df -h)</span>' +
      '<span class="mono"><strong>Total Disk Fisik:</strong> ' + esc(s.storage.total_disk_gb) + ' GB</span></div>' +
      (chips ? '<div class="disk-chips">' + chips + '</div>' : '') + mounts + '</div>';
  }

  function buildDetailHtml(s) {
    var ramRows = (s.memory.modules || []).length ? s.memory.modules.map(function(m) {
      return '<tr><td class="mono">' + esc(m.locator) + '</td><td class="mono">' + esc(m.size_gb) + ' GB</td><td>' + esc(m.type) +
        '</td><td class="mono">' + esc(m.speed) + '</td><td class="mono">' + esc(m.manufacturer) + ' ' + esc(m.part_number) +
        '</td><td class="mono">' + esc(m.serial_number) + '</td></tr>';
    }).join('') : '<tr><td colspan="6" class="mono">' + esc(s.memory.brands_summary) + '</td></tr>';
    var diskRows = (s.storage.disks || []).length ? s.storage.disks.map(function(d) {
      return '<tr><td class="mono">/dev/' + esc(d.name) + '</td><td>' + esc(d.media_type) + ' (' + esc(d.transport) +
        ')</td><td class="mono">' + esc(d.size_gb) + ' GB</td><td class="mono">' + esc(d.vendor) + ' ' + esc(d.model) +
        '</td><td class="mono">' + esc(d.serial) + '</td></tr>';
    }).join('') : '<tr><td colspan="5" class="mono">Tidak ada physical disk terdeteksi.</td></tr>';
    var gpuRows = (s.gpu.devices || []).map(function(g) {
      return '<tr><td>' + esc(g.kind) + '</td><td class="mono">' + esc(g.vendor) + ' ' + esc(g.model) + '</td><td class="mono">' +
        (g.vram_mb ? esc(g.vram_mb) + ' MB | ' : '') + esc(g.pci_bus_id) + (g.serial && g.serial !== '-' ? ' | SN: ' + esc(g.serial) : '') + '</td></tr>';
    }).join('');
    var nicRows = (s.network.interfaces || []).map(function(n) {
      return '<tr><td>NIC (' + esc(n.state) + ')</td><td class="mono">' + esc(n.name) + ' (' + esc(n.mac) + ')</td><td class="mono">' +
        (n.ipv4 && n.ipv4.length ? esc(n.ipv4.join(', ')) : '-') + (n.speed_mbps ? ' | ' + esc(n.speed_mbps) + 'Mb' : '') + '</td></tr>';
    }).join('');
    return '<div class="detail-grid">' +
      '<div><p class="sub-h">System, Motherboard &amp; BIOS</p><table class="dtable">' +
        '<tr><th>Form Factor</th><td class="mono">' + esc(s.system.form_factor) + '</td></tr>' +
        '<tr><th>System UUID</th><td class="mono">' + esc(s.system.system_uuid) + '</td></tr>' +
        '<tr><th>Asset Tag / Chassis</th><td class="mono">' + esc(s.system.asset_tag) + ' / ' + esc(s.system.chassis_type) + '</td></tr>' +
        '<tr><th>Motherboard</th><td class="mono">' + esc(s.system.baseboard_vendor) + ' ' + esc(s.system.baseboard_product) + ' (' + esc(s.system.baseboard_serial) + ')</td></tr>' +
        '<tr><th>BIOS</th><td class="mono">' + esc(s.system.bios_vendor) + ' ' + esc(s.system.bios_version) + ' (' + esc(s.system.bios_date) + ')</td></tr></table></div>' +
      '<div><p class="sub-h">RAM Modules (Per Slot)</p><table class="dtable"><thead><tr><th>Slot</th><th>Size</th><th>Type</th><th>Speed</th><th>Brand / Part</th><th>Serial</th></tr></thead><tbody>' + ramRows + '</tbody></table></div>' +
      '<div><p class="sub-h">Physical Disks</p><table class="dtable"><thead><tr><th>Dev</th><th>Type</th><th>Size</th><th>Vendor / Model</th><th>Serial</th></tr></thead><tbody>' + diskRows + '</tbody></table></div>' +
      '<div><p class="sub-h">GPU &amp; Network Interfaces</p><table class="dtable"><thead><tr><th>Kind</th><th>Device / Interface</th><th>Detail</th></tr></thead><tbody>' + gpuRows + nicRows + '</tbody></table></div></div>' +
      ((s.warnings || []).length ? '<div class="warn-note">Catatan: ' + esc(s.warnings.join('; ')) + '</div>' : '');
  }

  function buildTermHtml(s, host) {
    return '<div class="term-grid">' + (s.evidence || []).map(function(ev) {
      var rc = parseInt(ev.rc || 0, 10) || 0;
      return '<div class="term-window"><div class="term-bar"><div><span class="term-dots"><span class="term-dot td-r"></span><span class="term-dot td-y"></span><span class="term-dot td-g"></span></span>' +
        '<span class="term-title">' + esc(ev.title) + '</span><span> &bull; ' + esc(s.system.hostname) + ' (' + esc(host) + ') &bull; ' + esc(s.collected_at || reportTs) + '</span></div>' +
        '<span class="term-rc ' + (rc === 0 ? 'ok' : 'err') + '">exit ' + rc + '</span></div>' +
        '<pre class="term-body"><span class="t-prompt">root@' + esc(s.system.hostname) + ':~#</span> <span class="t-cmd">' + esc(ev.cmd) + '</span>\n' + esc(ev.output) + '</pre></div>';
    }).join('') + '</div>';
  }

  function hydrateDetails(det) {
    var box = det.querySelector('.lazy-box');
    if (!box || box.getAttribute('data-done') === '1') return;
    var item = hostByKey[det.getAttribute('data-host')];
    if (!item || !item.spec) return;
    box.innerHTML = det.getAttribute('data-kind') === 'term' ? buildTermHtml(item.spec, item.host) : buildDetailHtml(item.spec);
    box.setAttribute('data-done', '1');
  }

  function renderCard(item) {
    var h = item.host, c = item._cls, picked = selectedHosts.has(h) ? ' is-picked' : '', chk = selectedHosts.has(h) ? ' checked' : '';
    if (c.dtype === 'unreachable') {
      return '<article class="card is-unreach' + picked + '" data-host="' + esc(h) + '"><div class="card-head"><div class="title-block">' +
        '<input type="checkbox" class="host-pick no-print" data-host="' + esc(h) + '"' + chk + ' aria-label="Pilih ' + esc(h) + '">' +
        '<span class="host-title">' + esc(h) + '</span><span class="ip-pill">' + esc(h) + '</span><div class="os-line">SSH / sudo gagal diakses saat audit</div></div>' +
        '<div class="badges"><button type="button" class="btn-mini no-print" data-print-host="' + esc(h) + '" data-print-name="' + esc(h) + '">PDF</button>' +
        '<span class="badge b-bad">UNREACHABLE</span></div></div></article>';
    }
    var s = item.spec, cpuPct = parseInt(s.cpu.usage_pct_int || 0, 10) || 0, ramPct = parseInt(s.memory.usage_pct_int || 0, 10) || 0;
    var virt = (c.dtype === 'vm' && s.system.virtualization !== 'none') ? ' &bull; ' + esc(s.system.virtualization) : '';
    var ipNote = (s.network.primary_ips && s.network.primary_ips !== '-' && s.network.primary_ips !== h) ? '<span class="mono">IP: ' + esc(s.network.primary_ips) + '</span>' : '';
    var swapLine = Number(s.memory.swap_total_gb || 0) > 0 ? '<div class="m">Swap: ' + esc(s.memory.swap_used_gb || 0) + ' / ' + esc(s.memory.swap_total_gb) + ' GB</div>' : '';
    var evList = s.evidence || [];
    var termDet = evList.length ? '<details class="term-evidence" data-kind="term" data-host="' + esc(h) + '"' + (allTermOpen ? ' open' : '') + '>' +
      '<summary>Bukti Terminal / Command Snapshot (Dokumentasi PDF &mdash; ' + evList.length + ' Perintah)</summary><div class="lazy-box">' + (allTermOpen ? buildTermHtml(s, h) : '') + '</div></details>' : '';
    return '<article class="card' + picked + '" data-host="' + esc(h) + '" data-type="' + c.dtype + '">' +
      '<div class="card-head"><div class="title-block">' +
        '<input type="checkbox" class="host-pick no-print" data-host="' + esc(h) + '"' + chk + ' aria-label="Pilih ' + esc(s.system.hostname) + ' (' + esc(h) + ')">' +
        '<span class="host-title">' + esc(s.system.hostname) + '</span><span class="ip-pill">' + esc(h) + '</span>' + ipNote +
        '<div class="os-line">' + esc(s.system.os_pretty) + ' &bull; Kernel ' + esc(s.system.kernel) + ' &bull; Uptime ' + esc(s.system.uptime_human) + '</div></div>' +
        '<div class="badges"><button type="button" class="btn-mini no-print" data-print-host="' + esc(h) + '" data-print-name="' + esc(s.system.hostname) + '" title="Export PDF khusus server ini">PDF</button>' +
        '<span class="badge ' + c.bcls + '">' + esc(c.stype) + virt + '</span>' +
        (c.gpu ? '<span class="badge b-gpu">' + esc(s.gpu.discrete_count) + 'x GPU</span>' : '') + '<span class="badge b-ok">OK</span></div></div>' +
      '<div class="summary-cols">' +
        '<div class="kv"><div class="k">System &amp; Serial Number</div><div class="v">' + esc(s.system.manufacturer) + ' ' + esc(s.system.product_name) + '</div><div class="m">SN: ' + esc(s.system.serial_number) + ' | Board: ' + esc(s.system.baseboard_serial) + '</div></div>' +
        '<div class="kv"><div class="k">CPU &amp; Live Usage</div><div class="v">' + esc(s.cpu.model) + '</div><div class="m">' + esc(s.cpu.sockets) + ' Socket / ' + esc(s.cpu.physical_cores) + ' Core / ' + esc(s.cpu.logical_threads) + ' Thread</div>' +
          '<div class="usage-meter"><div class="usage-top"><span><strong>Usage: ' + esc(s.cpu.usage_pct || 0) + '%</strong></span><span>Load: ' + esc(s.cpu.load_avg || '-') + '</span></div>' +
          '<div class="bar-track"><div class="bar-fill ' + barCls(cpuPct) + '" style="width:' + cpuPct + '%"></div></div></div></div>' +
        '<div class="kv"><div class="k">Memory (RAM) &amp; Live Usage</div><div class="v">' + esc(s.memory.total_gb) + ' GB (' + esc(s.memory.slots_used) + '/' + esc(s.memory.slots_total) + ' slot)</div><div class="m">' + esc(s.memory.brands_summary) + '</div>' +
          '<div class="usage-meter"><div class="usage-top"><span><strong>Used: ' + esc(s.memory.used_gb || 0) + ' / ' + esc(s.memory.total_gb) + ' GB (' + esc(s.memory.usage_pct || 0) + '%)</strong></span><span>Avail: ' + esc(s.memory.avail_gb || 0) + ' GB</span></div>' +
          '<div class="bar-track"><div class="bar-fill ' + barCls(ramPct) + '" style="width:' + ramPct + '%"></div></div>' + swapLine + '</div></div>' +
        '<div class="kv"><div class="k">GPU</div><div class="v">' + esc(s.gpu.gpu_summary) + '</div><div class="m">Driver: ' + esc(s.gpu.nvidia_driver_version) + ' | CUDA: ' + esc(s.gpu.cuda_version) + '</div></div></div>' +
      renderHtop(s, h) + renderStorage(s) +
      '<details class="detail-panel" data-kind="detail" data-host="' + esc(h) + '"><summary>Detail Lengkap (DIMM RAM, Disk Serial, Motherboard/BIOS, GPU &amp; NIC)</summary><div class="lazy-box"></div></details>' +
      termDet + '</article>';
  }

  function renderTableRow(item) {
    var h = item.host, c = item._cls, chk = selectedHosts.has(h) ? ' checked' : '';
    if (c.dtype === 'unreachable') {
      return '<tr><td class="no-print"><input type="checkbox" class="host-pick" data-host="' + esc(h) + '"' + chk + '></td><td class="mono">' + esc(h) +
        '</td><td>-</td><td>-</td><td>-</td><td>-</td><td>-</td><td>-</td><td>-</td><td><span class="badge b-bad">UNREACHABLE</span></td>' +
        '<td class="no-print"><button type="button" class="btn-mini" data-print-host="' + esc(h) + '" data-print-name="' + esc(h) + '">PDF</button></td></tr>';
    }
    var s = item.spec;
    return '<tr><td class="no-print"><input type="checkbox" class="host-pick" data-host="' + esc(h) + '"' + chk + '></td>' +
      '<td class="mono"><strong>' + esc(h) + '</strong></td><td><strong>' + esc(s.system.hostname) + '</strong><div class="mono" style="color:var(--muted);">' + esc(s.system.os_pretty) + '</div></td>' +
      '<td><span class="badge ' + c.bcls + '">' + esc(c.stype) + '</span></td><td>' + esc(s.system.manufacturer) + ' ' + esc(s.system.product_name) + '<div class="mono" style="color:var(--muted);">SN: ' + esc(s.system.serial_number) + '</div></td>' +
      '<td>' + esc(s.cpu.model) + '<div class="mono" style="color:var(--muted);">' + esc(s.cpu.physical_cores) + 'C/' + esc(s.cpu.logical_threads) + 'T &bull; Usage ' + esc(s.cpu.usage_pct || 0) + '% (Load ' + esc(s.cpu.load_avg || '-') + ')</div></td>' +
      '<td><strong>' + esc(s.memory.total_gb) + ' GB</strong><div class="mono" style="color:var(--muted);">Used ' + esc(s.memory.used_gb || 0) + ' GB (' + esc(s.memory.usage_pct || 0) + '%) &bull; ' + esc(s.memory.brands_summary) + '</div></td>' +
      '<td><strong>' + esc(s.storage.total_disk_gb) + ' GB Disk</strong><div class="mono" style="color:var(--muted);">' + esc(s.storage.mounts_summary) + '</div></td>' +
      '<td>' + esc(s.gpu.gpu_summary) + '</td><td><span class="badge b-ok">OK</span></td>' +
      '<td class="no-print"><button type="button" class="btn-mini" data-print-host="' + esc(h) + '" data-print-name="' + esc(s.system.hostname) + '">PDF</button></td></tr>';
  }

  function getFiltered() {
    var q = (document.getElementById('searchBox').value || '').toLowerCase().trim();
    return allHosts.filter(function(item) {
      var c = item._cls;
      var okFilter = activeFilter === 'all' || (activeFilter === 'baremetal' && c.dtype === 'baremetal') ||
        (activeFilter === 'minipc' && c.dtype === 'minipc') || (activeFilter === 'vm' && c.dtype === 'vm') ||
        (activeFilter === 'gpu' && c.gpu) || (activeFilter === 'unreachable' && c.dtype === 'unreachable');
      return okFilter && (!q || item._search.indexOf(q) !== -1);
    });
  }

  function renderView(forceCards) {
    var list = getFiltered(), grid = document.getElementById('serverGrid'), wrap = document.getElementById('serverTableWrap');
    var slice = list.slice(0, visibleLimit), useCards = forceCards || viewMode === 'card';
    if (useCards) {
      grid.innerHTML = slice.map(renderCard).join('');
      wrap.innerHTML = '';
      grid.classList.remove('hidden');
      wrap.classList.remove('active');
    } else {
      grid.innerHTML = '';
      wrap.innerHTML = '<table class="fleet-table"><thead><tr><th class="no-print">Pilih</th><th>Host / IP</th><th>Hostname</th><th>Tipe</th>' +
        '<th>Model &amp; Serial</th><th>CPU</th><th>RAM</th><th>Storage &amp; Mounts (df -h)</th><th>GPU</th><th>Status</th><th class="no-print">Aksi</th></tr></thead><tbody>' +
        slice.map(renderTableRow).join('') + '</tbody></table>';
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
    var hdr = 'host,status,hostname,server_type,form_factor,manufacturer,product_name,serial_number,board_serial,cpu_model,cpu_sockets,cpu_cores,cpu_threads,cpu_usage_pct,cpu_load_avg,ram_total_gb,ram_used_gb,ram_avail_gb,ram_usage_pct,ram_slots_used,ram_slots_total,ram_detail,storage_total_gb,disks_detail,mounts_summary,gpu_summary,gpu_driver,os,kernel,primary_ips';
    return [hdr].concat(items.map(function(item) {
      if (item.status !== 'OK' || !item.spec) return csvCell(item.host) + ',UNREACHABLE,-,-,-,-,-,-,-,-,0,0,0,0,-,0,0,0,0,0,0,-,0,-,-,-,-,-,-,-';
      var s = item.spec;
      return [
        csvCell(item.host), 'OK', csvCell(s.system.hostname), csvCell(s.system.server_type || 'Bare-Metal'), csvCell(s.system.form_factor),
        csvCell(s.system.manufacturer), csvCell(s.system.product_name), csvCell(s.system.serial_number), csvCell(s.system.baseboard_serial),
        csvCell(s.cpu.model), s.cpu.sockets, s.cpu.physical_cores, s.cpu.logical_threads, s.cpu.usage_pct || 0, csvCell(s.cpu.load_avg || '-'),
        s.memory.total_gb, s.memory.used_gb || 0, s.memory.avail_gb || 0, s.memory.usage_pct || 0, s.memory.slots_used, s.memory.slots_total, csvCell(s.memory.brands_summary),
        s.storage.total_disk_gb, csvCell(s.storage.disks_summary), csvCell(s.storage.mounts_summary), csvCell(s.gpu.gpu_summary),
        csvCell(s.gpu.nvidia_driver_version), csvCell(s.system.os_pretty), csvCell(s.system.kernel), csvCell(s.network.primary_ips)
      ].join(',');
    })).join('\r\n') + '\r\n';
  }

  function downloadCsv(items, suffix) {
    var blob = new Blob(['\uFEFF' + buildCsv(items)], { type: 'text/csv;charset=utf-8;' });
    var url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = 'server-specs-' + reportTs + suffix + '.csv';
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(function() { URL.revokeObjectURL(url); }, 1000);
  }

  function prepareForPrint(singleHost, singleName) {
    if (isPrintPrepared) return;
    isPrintPrepared = true;
    var targets = singleHost ? [hostByKey[singleHost]].filter(Boolean) :
      (selectedHosts.size > 0 ? allHosts.filter(function(x) { return selectedHosts.has(x.host); }) : getFiltered());
    document.body.classList.toggle('print-subset', targets.length > 0 && targets.length < allHosts.length);
    if (targets.length === 1) document.title = 'Spec-' + (singleName || targets[0].host).replace(/[^a-zA-Z0-9._-]+/g, '-') + '-' + reportTs;
    var grid = document.getElementById('serverGrid');
    grid.innerHTML = targets.map(renderCard).join('');
    grid.classList.remove('hidden');
    document.getElementById('serverTableWrap').classList.remove('active');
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
