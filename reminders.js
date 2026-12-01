/* Watch & Pray: shared reminder tools (calendar file + on-device notifications) */
(function () {
  var CODES = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
  var KEY = 'wp_notify';
  var timer = null;
  var p2 = function (n) { return String(n).padStart(2, '0'); };

  function stamp(d) { // floating local time, e.g. 20261202T210000
    return d.getFullYear() + p2(d.getMonth() + 1) + p2(d.getDate()) + 'T' + p2(d.getHours()) + p2(d.getMinutes()) + '00';
  }
  function utcStamp(d) { return d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, ''); }
  function esc(s) { return String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n'); }
  function fold(line) { var out = [], l = line; while (l.length > 73) { out.push(l.slice(0, 73)); l = ' ' + l.slice(73); } out.push(l); return out.join('\r\n'); }
  function uniqDays(slot) { return Array.from(new Set(slot.days)).sort(); }
  function rule(slot) { var d = uniqDays(slot); return d.length === 7 ? 'FREQ=DAILY' : 'FREQ=WEEKLY;BYDAY=' + d.map(function (k) { return CODES[k]; }).join(','); }
  function title(who) { return 'Watch & Pray: ' + who.slice(0, 3).join(', ') + (who.length > 3 ? '…' : ''); }

  // next time this slot happens after `from` (ms), or null
  function nextOccurrence(slot, from) {
    var hm = slot.time.split(':').map(Number), now = new Date(from || Date.now());
    for (var o = 0; o < 8; o++) {
      var c = new Date(now.getFullYear(), now.getMonth(), now.getDate() + o, hm[0], hm[1], 0);
      if (c > now && slot.days.indexOf(c.getDay()) !== -1) return c;
    }
    return null;
  }

  // Build a repeating .ics event with an alarm at the start time
  function ics(slot, who) {
    var start = nextOccurrence(slot) || new Date(), end = new Date(start.getTime() + (slot.dur || 15) * 60000);
    var lines = [
      'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Watch & Pray//Reminders//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
      'BEGIN:VEVENT',
      'UID:wp-' + slot.time.replace(':', '') + '-' + uniqDays(slot).join('') + '@watchandpray',
      'DTSTAMP:' + utcStamp(new Date()),
      'DTSTART:' + stamp(start), 'DTEND:' + stamp(end),
      'RRULE:' + rule(slot),
      'SUMMARY:' + esc(title(who)),
      'DESCRIPTION:' + esc('Time to pray.\nPraying for: ' + who.join(', ')),
      'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + esc('Time to pray'), 'TRIGGER:PT0S', 'END:VALARM',
      'END:VEVENT', 'END:VCALENDAR'
    ];
    return lines.map(fold).join('\r\n') + '\r\n';
  }

  function downloadIcs(slot, who) {
    var blob = new Blob([ics(slot, who)], { type: 'text/calendar;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'watch-and-pray-' + slot.time.replace(':', '') + '.ics';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  }

  // ---- on-device notifications (work while the site is open in a browser tab or installed app)
  function savedPlan() {
    try {
      var p = JSON.parse(localStorage.getItem('wp_plan') || 'null');
      if (p && Array.isArray(p.slots) && p.slots.length) return { who: (p.who || []).map(String), slots: p.slots };
    } catch (e) {}
    return null;
  }
  function notifyOn() {
    try { return localStorage.getItem(KEY) === '1' && 'Notification' in window && Notification.permission === 'granted'; } catch (e) { return false; }
  }
  async function enableNotifications() {
    if (!('Notification' in window)) { alert('This browser does not support notifications.'); return false; }
    var r = await Notification.requestPermission();
    if (r !== 'granted') { alert('Notifications are blocked. You can allow them in your browser settings.'); return false; }
    try { localStorage.setItem(KEY, '1'); } catch (e) {}
    arm();
    return true;
  }
  function nextSlot(plan, from) {
    var best = null;
    plan.slots.forEach(function (s) {
      var at = nextOccurrence(s, from);
      if (at && (!best || at < best.at)) best = { at: at, slot: s };
    });
    return best;
  }
  async function fire(plan, at) {
    var opt = { body: 'Praying for: ' + (plan.who.slice(0, 4).join(', ') || 'revival'), icon: '/icons/icon-192.png', tag: 'wp-' + at.getTime(), data: { url: '/feed' } };
    try {
      var reg = await navigator.serviceWorker.getRegistration();
      if (reg) { await reg.showNotification('Time to pray', opt); return; }
    } catch (e) {}
    try { new Notification('Time to pray', opt); } catch (e) {}
  }
  function arm() {
    clearTimeout(timer);
    if (!notifyOn()) return;
    var plan = savedPlan(); if (!plan) return;
    var b = nextSlot(plan); if (!b) return;
    timer = setTimeout(function () { fire(plan, b.at); setTimeout(arm, 61000); }, Math.max(b.at - Date.now(), 1000));
  }

  window.WPR = { ics: ics, downloadIcs: downloadIcs, notifyOn: notifyOn, enableNotifications: enableNotifications, arm: arm, nextOccurrence: nextOccurrence };

  document.addEventListener('visibilitychange', function () { if (!document.hidden) arm(); });
  window.addEventListener('storage', function (e) { if (e.key === 'wp_plan' || e.key === KEY) arm(); });
  window.addEventListener('load', function () {
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(function () {});
    arm();
  });
})();
