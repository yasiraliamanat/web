(function () {
  var fileInput = document.getElementById('shorts-file-input');
  var dropInput = document.getElementById('shorts-drop-input');
  var emptyState = document.getElementById('shorts-empty');
  var workspace = document.getElementById('shorts-workspace');
  var previewVideo = document.getElementById('shorts-preview');
  var startRange = document.getElementById('shorts-start');
  var endRange = document.getElementById('shorts-end');
  var startLabel = document.getElementById('shorts-start-label');
  var endLabel = document.getElementById('shorts-end-label');
  var durationLabel = document.getElementById('shorts-duration-label');
  var statusEl = document.getElementById('shorts-status');
  var gridEl = document.getElementById('shorts-grid');
  var previewSelBtn = document.getElementById('shorts-preview-btn');
  var downloadCustomBtn = document.getElementById('shorts-download-btn');

  if (!previewVideo) return;

  var videoUrl = '';
  var videoDuration = 0;
  var clipSize = 30;
  var stopAt = null;
  var isExporting = false;

  function tr(k) {
    return window.TCM_I18N ? window.TCM_I18N.t(k) : k;
  }

  function formatClock(sec) {
    sec = Math.max(0, Math.round(sec || 0));
    var m = Math.floor(sec / 60);
    var s = sec % 60;
    return m + ':' + String(s).padStart(2, '0');
  }

  function handleFile(file) {
    if (!file) return;
    if (videoUrl) URL.revokeObjectURL(videoUrl);
    videoUrl = URL.createObjectURL(file);
    previewVideo.src = videoUrl;
    emptyState.classList.add('hidden');
    workspace.classList.remove('hidden');
    statusEl.textContent = tr('Loaded:') + ' ' + file.name;
  }

  if (fileInput) {
    fileInput.addEventListener('change', function (e) {
      if (e.target.files[0]) handleFile(e.target.files[0]);
      e.target.value = '';
    });
  }

  if (dropInput) {
    dropInput.addEventListener('change', function (e) {
      if (e.target.files[0]) handleFile(e.target.files[0]);
      e.target.value = '';
    });
  }

  document.querySelectorAll('[data-clip-size]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      clipSize = Number(btn.getAttribute('data-clip-size'));
      document.querySelectorAll('[data-clip-size]').forEach(function (b) {
        b.classList.toggle('active', b === btn);
      });
      if (videoDuration > 0) {
        endRange.value = Math.min(Math.floor(videoDuration), Number(startRange.value) + clipSize);
        syncLabels();
        renderClipsGrid();
      }
    });
  });

  function syncLabels() {
    var s = Number(startRange.value);
    var en = Number(endRange.value);
    if (en <= s) {
      en = Math.min(Number(endRange.max), s + 1);
      endRange.value = en;
    }
    startLabel.textContent = formatClock(s);
    endLabel.textContent = formatClock(en);
  }

  previewVideo.addEventListener('loadedmetadata', function () {
    videoDuration = previewVideo.duration || 0;
    durationLabel.textContent = tr('Total:') + ' ' + formatClock(videoDuration);
    startRange.max = Math.max(1, Math.floor(videoDuration - 1));
    endRange.max = Math.max(1, Math.floor(videoDuration));
    startRange.value = 0;
    endRange.value = Math.min(Math.floor(videoDuration), clipSize);
    syncLabels();
    renderClipsGrid();
  });

  window.TCM_ON_LANG_CHANGE = function () {
    if (videoDuration > 0) {
      durationLabel.textContent = tr('Total:') + ' ' + formatClock(videoDuration);
      renderClipsGrid();
    }
  };

  previewVideo.addEventListener('timeupdate', function () {
    if (stopAt !== null && previewVideo.currentTime >= stopAt) {
      previewVideo.pause();
      stopAt = null;
    }
  });

  startRange.addEventListener('input', function () {
    previewVideo.currentTime = Number(startRange.value);
    syncLabels();
  });

  endRange.addEventListener('input', syncLabels);

  if (previewSelBtn) {
    previewSelBtn.addEventListener('click', function () {
      var s = Number(startRange.value);
      var en = Number(endRange.value);
      stopAt = en;
      previewVideo.currentTime = s;
      previewVideo.play();
    });
  }

  if (downloadCustomBtn) {
    downloadCustomBtn.addEventListener('click', function () {
      exportSegment(Number(startRange.value), Number(endRange.value), 'theclipmaker-short');
    });
  }

  function renderClipsGrid() {
    gridEl.innerHTML = '';
    if (!videoDuration || videoDuration < 1) return;
    var cursor = 0;
    var idx = 1;
    while (cursor < videoDuration - 0.5) {
      var end = Math.min(videoDuration, cursor + clipSize);
      (function (partIdx, s, e) {
        var card = document.createElement('div');
        card.className = 'short-item';
        card.innerHTML =
          '<div class="short-meta"><strong>' +
          tr('Short') + ' ' +
          partIdx +
          '</strong><span class="tabular-nums">' +
          formatClock(s) +
          ' - ' +
          formatClock(e) +
          '</span></div><div class="short-actions">' +
          '<button type="button" class="btn btn-dark" style="min-height:38px;padding:6px 10px;font-size:12px;">' + tr('Play') + '</button>' +
          '<button type="button" class="btn btn-red" style="min-height:38px;padding:6px 10px;font-size:12px;">' + tr('Download') + '</button></div>';
        var btns = card.querySelectorAll('button');
        btns[0].addEventListener('click', function () {
          startRange.value = Math.floor(s);
          endRange.value = Math.ceil(e);
          syncLabels();
          stopAt = e;
          previewVideo.currentTime = s;
          previewVideo.play();
        });
        btns[1].addEventListener('click', function () {
          exportSegment(s, e, 'short-' + partIdx + '-' + clipSize + 's');
        });
        gridEl.appendChild(card);
      })(idx, cursor, end);
      cursor = end;
      idx++;
    }
  }

  async function exportSegment(sTime, eTime, label) {
    if (!videoUrl || isExporting) return;
    isExporting = true;
    statusEl.textContent = label + ' — ' + tr('Cutting clip... Please wait while rendering in browser.');
    try {
      var vid = document.createElement('video');
      vid.src = videoUrl;
      vid.playsInline = true;
      await new Promise(function (res) {
        vid.onloadedmetadata = res;
      });

      var canvas = document.createElement('canvas');
      canvas.width = 720;
      canvas.height = 1280;
      var ctx = canvas.getContext('2d');

      vid.currentTime = sTime;
      await new Promise(function (res) {
        vid.onseeked = res;
      });

      var stream = canvas.captureStream(30);
      var ac = null;
      try {
        ac = new (window.AudioContext || window.webkitAudioContext)();
        var src = ac.createMediaElementSource(vid);
        var dest = ac.createMediaStreamDestination();
        src.connect(dest);
        dest.stream.getAudioTracks().forEach(function (t) {
          stream.addTrack(t);
        });
      } catch (e) {}

      var mimeType = '';
      if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported) {
        if (MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')) mimeType = 'video/webm;codecs=vp9,opus';
        else if (MediaRecorder.isTypeSupported('video/webm')) mimeType = 'video/webm';
        else if (MediaRecorder.isTypeSupported('video/mp4')) mimeType = 'video/mp4';
      }

      var recorder = mimeType ? new MediaRecorder(stream, { mimeType: mimeType }) : new MediaRecorder(stream);
      var chunks = [];
      recorder.ondataavailable = function (ev) {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };
      var stopped = new Promise(function (res) {
        recorder.onstop = function () {
          res(new Blob(chunks, { type: mimeType || 'video/webm' }));
        };
      });

      recorder.start(100);
      await vid.play();

      await new Promise(function (res) {
        function draw() {
          ctx.fillStyle = '#000';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          var sr = (vid.videoWidth || 16) / (vid.videoHeight || 9);
          var dw = canvas.width;
          var dh = dw / sr;
          if (dh > canvas.height) {
            dh = canvas.height;
            dw = dh * sr;
          }
          ctx.drawImage(vid, (canvas.width - dw) / 2, (canvas.height - dh) / 2, dw, dh);
          if (vid.currentTime >= eTime || vid.ended) {
            vid.pause();
            if (recorder.state !== 'inactive') recorder.stop();
            res();
            return;
          }
          requestAnimationFrame(draw);
        }
        requestAnimationFrame(draw);
      });

      var blob = await stopped;
      if (ac) {
        try {
          await ac.close();
        } catch (e) {}
      }
      var ext = mimeType && mimeType.indexOf('mp4') !== -1 ? '.mp4' : '.webm';
      var dlUrl = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = dlUrl;
      a.download = label + ext;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(function () {
        URL.revokeObjectURL(dlUrl);
      }, 3000);
      statusEl.textContent = label + ' — ' + tr('Clip exported and downloaded.');
    } catch (err) {
      statusEl.textContent = tr('Could not export clip in this browser.');
    } finally {
      isExporting = false;
    }
  }
})();
