(function() {
  var activeFilter = 'all';
  var buttons = document.querySelectorAll('.fbtn');
  var kpis = document.querySelectorAll('.kpi.is-click');
  var searchBox = document.getElementById('searchBox');
  var serverGrid = document.getElementById('serverGrid');
  var serverTableWrap = document.getElementById('serverTableWrap');
  var cards = document.querySelectorAll('#serverGrid .card');
  var tableRows = document.querySelectorAll('#fleetTableBody tr');
  var pickBoxes = document.querySelectorAll('.host-pick');
  var matchCountEl = document.getElementById('matchCount');
  var printPdfBtn = document.getElementById('printPdfBtn');
  var dlFilteredCsvBtn = document.getElementById('dlFilteredCsvBtn');
  var selectVisibleBtn = document.getElementById('selectVisibleBtn');
  var clearSelectBtn = document.getElementById('clearSelectBtn');
  var emptyStateEl = document.getElementById('emptyState');
  var viewCardBtn = document.getElementById('viewCardBtn');
  var viewTableBtn = document.getElementById('viewTableBtn');
  var payload = JSON.parse(document.getElementById('csvPayload').textContent);
  var totalHosts = payload.order ? payload.order.length : cards.length;
  var selectedHosts = new Set();
  var origTitle = document.title;
  var isPrintPrepared = false;
  var savedDetails = [];

  function matches(el, q) {
    var tp = el.getAttribute('data-type');
    var gpu = el.getAttribute('data-gpu');
    var txt = el.textContent.toLowerCase();
    var okFilter = (activeFilter === 'all') ||
                   (activeFilter === 'baremetal' && tp === 'baremetal') ||
                   (activeFilter === 'minipc' && tp === 'minipc') ||
                   (activeFilter === 'vm' && tp === 'vm') ||
                   (activeFilter === 'gpu' && gpu === 'yes') ||
                   (activeFilter === 'unreachable' && tp === 'unreachable');
    var okSearch = !q || txt.indexOf(q) !== -1;
    return okFilter && okSearch;
  }

  function updateExportButtons(visibleCount) {
    if (selectedHosts.size > 0) {
      printPdfBtn.textContent = 'Export PDF (' + selectedHosts.size + ' dipilih)';
      dlFilteredCsvBtn.textContent = 'Export CSV (' + selectedHosts.size + ' dipilih)';
      clearSelectBtn.style.display = '';
    } else {
      printPdfBtn.textContent = 'Export PDF (Print)';
      dlFilteredCsvBtn.textContent = 'Export CSV (' + visibleCount + ')';
      clearSelectBtn.style.display = 'none';
    }
  }

  function syncPickUi() {
    pickBoxes.forEach(function(cb) {
      cb.checked = selectedHosts.has(cb.getAttribute('data-host'));
    });
    cards.forEach(function(c) {
      c.classList.toggle('is-picked', selectedHosts.has(c.getAttribute('data-host')));
    });
  }

  function apply() {
    var q = (searchBox.value || '').toLowerCase().trim();
    var visibleMap = {};
    var visibleCount = 0;

    cards.forEach(function(c) {
      var show = matches(c, q);
      c.style.display = show ? '' : 'none';
      if (show) {
        visibleMap[c.getAttribute('data-host')] = true;
        visibleCount++;
      }
    });

    tableRows.forEach(function(r) {
      r.style.display = visibleMap[r.getAttribute('data-host')] ? '' : 'none';
    });

    var selText = selectedHosts.size > 0 ? ' • ' + selectedHosts.size + ' dipilih' : '';
    matchCountEl.textContent = 'Menampilkan ' + visibleCount + ' dari ' + totalHosts + ' server' + selText;
    updateExportButtons(visibleCount);
    emptyStateEl.classList.toggle('show', visibleCount === 0);
  }

  function setFilter(nextFilter) {
    activeFilter = nextFilter;
    buttons.forEach(function(x) {
      x.classList.toggle('active', x.getAttribute('data-filter') === nextFilter);
    });
    apply();
  }

  buttons.forEach(function(b) {
    b.addEventListener('click', function() { setFilter(b.getAttribute('data-filter')); });
  });
  kpis.forEach(function(k) {
    k.addEventListener('click', function() { setFilter(k.getAttribute('data-jump')); });
  });
  searchBox.addEventListener('input', apply);

  pickBoxes.forEach(function(cb) {
    cb.addEventListener('change', function() {
      var h = cb.getAttribute('data-host');
      if (cb.checked) selectedHosts.add(h);
      else selectedHosts.delete(h);
      syncPickUi();
      apply();
    });
  });

  selectVisibleBtn.addEventListener('click', function() {
    cards.forEach(function(c) {
      if (c.style.display !== 'none') selectedHosts.add(c.getAttribute('data-host'));
    });
    syncPickUi();
    apply();
  });

  clearSelectBtn.addEventListener('click', function() {
    selectedHosts.clear();
    syncPickUi();
    apply();
  });

  viewCardBtn.addEventListener('click', function() {
    viewCardBtn.classList.add('active');
    viewTableBtn.classList.remove('active');
    serverGrid.classList.remove('hidden');
    serverTableWrap.classList.remove('active');
  });

  viewTableBtn.addEventListener('click', function() {
    viewTableBtn.classList.add('active');
    viewCardBtn.classList.remove('active');
    serverGrid.classList.add('hidden');
    serverTableWrap.classList.add('active');
  });

  function downloadCsv(hosts, suffix) {
    var lines = payload.header ? [payload.header] : [];
    hosts.forEach(function(h) {
      if (payload.rows && payload.rows[h]) lines.push(payload.rows[h]);
    });
    var blob = new Blob(['\uFEFF' + lines.join('\r\n') + '\r\n'], { type: 'text/csv;charset=utf-8;' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = 'server-specs-{{ report_ts | e }}' + suffix + '.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function() { URL.revokeObjectURL(url); }, 1000);
  }

  dlFilteredCsvBtn.addEventListener('click', function() {
    var target = [];
    if (selectedHosts.size > 0) {
      (payload.order || []).forEach(function(h) { if (selectedHosts.has(h)) target.push(h); });
      downloadCsv(target, '-selected');
      return;
    }
    cards.forEach(function(c) {
      if (c.style.display !== 'none') target.push(c.getAttribute('data-host'));
    });
    downloadCsv(target, target.length === totalHosts ? '' : '-filtered');
  });

  document.getElementById('dlAllCsvBtn').addEventListener('click', function() {
    downloadCsv(payload.order || [], '-all');
  });

  var termDetails = document.querySelectorAll('.term-evidence');
  var toggleTermBtn = document.getElementById('toggleTermBtn');
  var allTermOpen = false;
  if (toggleTermBtn) {
    toggleTermBtn.addEventListener('click', function() {
      allTermOpen = !allTermOpen;
      termDetails.forEach(function(d) { d.open = allTermOpen; });
      toggleTermBtn.textContent = allTermOpen ? 'Tutup Bukti Terminal' : 'Buka Bukti Terminal';
    });
  }

  function resolvePrintTargets(singleHost) {
    var set = new Set();
    if (singleHost) {
      set.add(singleHost);
      return set;
    }
    if (selectedHosts.size > 0) return new Set(selectedHosts);
    cards.forEach(function(c) {
      if (c.style.display !== 'none') set.add(c.getAttribute('data-host'));
    });
    return set;
  }

  function prepareForPrint(singleHost, singleName) {
    if (isPrintPrepared) return;
    isPrintPrepared = true;
    var targets = resolvePrintTargets(singleHost);
    var isSubset = targets.size > 0 && targets.size < totalHosts;
    document.body.classList.toggle('print-subset', isSubset);
    if (targets.size === 1) {
      var onlyHost = Array.from(targets)[0];
      var safeName = (singleName || onlyHost).replace(/[^a-zA-Z0-9._-]+/g, '-');
      document.title = 'Spec-' + safeName + '-{{ report_ts | e }}';
    }

    savedDetails = [];
    cards.forEach(function(c) {
      var h = c.getAttribute('data-host');
      var include = targets.has(h);
      c.classList.toggle('print-hidden', !include);
      if (include) {
        c.querySelectorAll('details').forEach(function(d) {
          savedDetails.push({ el: d, wasOpen: d.open });
          d.open = true;
        });
      }
    });
  }

  function restoreAfterPrint() {
    if (!isPrintPrepared) return;
    document.title = origTitle;
    document.body.classList.remove('print-subset');
    cards.forEach(function(c) { c.classList.remove('print-hidden'); });
    savedDetails.forEach(function(item) { item.el.open = item.wasOpen; });
    savedDetails = [];
    isPrintPrepared = false;
  }

  window.addEventListener('beforeprint', function() { prepareForPrint(null, null); });
  window.addEventListener('afterprint', restoreAfterPrint);

  printPdfBtn.addEventListener('click', function() {
    prepareForPrint(null, null);
    window.print();
  });

  document.querySelectorAll('[data-print-host]').forEach(function(btn) {
    btn.addEventListener('click', function() {
      prepareForPrint(btn.getAttribute('data-print-host'), btn.getAttribute('data-print-name'));
      window.print();
    });
  });

  syncPickUi();
  apply();
})();
