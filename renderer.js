console.log("✅ PRO Renderer loaded");

const video = document.getElementById("video");
const canvas = document.getElementById("overlay");
const ctx = canvas.getContext("2d");

let detecting = false;

let stats = { ball: 0, person: 0, bat: 0 };
let timeline = [];
let confidenceHistory = [];
let ballTrail = [];

// VIDEO START
video.addEventListener("play", () => {
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;

  canvas.style.width = video.clientWidth + "px";
  canvas.style.height = video.clientHeight + "px";

  detecting = true;
  detectFrame();
});

video.addEventListener("pause", () => detecting = false);

// MAIN LOOP
async function detectFrame() {

  if (!detecting || video.paused || video.ended) return;

  try {

    const tempCanvas = document.createElement("canvas");
    tempCanvas.width = 416;
    tempCanvas.height = 416;

    const tempCtx = tempCanvas.getContext("2d");
    tempCtx.drawImage(video, 0, 0, 416, 416);

    const frameData = tempCanvas.toDataURL("image/jpeg");

    const response = await fetch("http://127.0.0.1:5000/detect", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ image: frameData })
    });

    const data = await response.json();

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    stats = { ball: 0, person: 0, bat: 0 };

    let frameConf = [];

    const scaleX = canvas.width / 416;
    const scaleY = canvas.height / 416;

    if (data.detections) {
      data.detections.forEach(det => {

        if (det.confidence < 0.5) return;

        frameConf.push(det.confidence);

        let x1 = det.x1 * scaleX;
        let y1 = det.y1 * scaleY;
        let x2 = det.x2 * scaleX;
        let y2 = det.y2 * scaleY;

        let color = "#00FFAA";
        let label = "Object";

        if (det.class === "person") {
          color = "#00E0FF";
          label = "Player";
        }
        if (det.class === "sports ball") {
          color = "#FFD700";
          label = "Ball";
        }
        if (det.class === "baseball bat") {
          color = "#FF7A00";
          label = "Bat";
        }

        const px = Math.round(x1) + 0.5;
        const py = Math.round(y1) + 0.5;
        const pw = Math.round(x2 - x1);
        const ph = Math.round(y2 - y1);

        ctx.globalAlpha = 1;

        // DOUBLE STROKE BOX
        ctx.strokeStyle = "#000";
        ctx.lineWidth = 4;
        ctx.strokeRect(px, py, pw, ph);

        ctx.strokeStyle = color;
        ctx.lineWidth = 2;
        ctx.strokeRect(px, py, pw, ph);

        // LABEL
        ctx.font = "bold 14px Arial";
        const textWidth = ctx.measureText(label).width;

        ctx.fillStyle = color;
        ctx.fillRect(px, py - 22, textWidth + 12, 22);

        ctx.fillStyle = "#000";
        ctx.fillText(label, px + 6, py - 6);

        // BALL TRAIL
        if (det.class === "sports ball") {

          let cx = (x1 + x2) / 2;
          let cy = (y1 + y2) / 2;

          let last = ballTrail[ballTrail.length - 1];

          if (last) {
            cx = last.x * 0.7 + cx * 0.3;
            cy = last.y * 0.7 + cy * 0.3;
          }

          ballTrail.push({ x: cx, y: cy });

          if (ballTrail.length > 25) ballTrail.shift();
        }

        // STATS
        if (det.class === "sports ball") stats.ball++;
        if (det.class === "person") stats.person++;
        if (det.class === "baseball bat") stats.bat++;

        // TIMELINE
        const t = video.currentTime.toFixed(1);
        timeline.push(`${t}s - ${det.class}`);
        if (timeline.length > 15) timeline.shift();

      });
    }

    // DRAW TRAIL
    if (ballTrail.length > 1) {
      ctx.beginPath();
      for (let i = 0; i < ballTrail.length - 1; i++) {
        ctx.moveTo(ballTrail[i].x, ballTrail[i].y);
        ctx.lineTo(ballTrail[i + 1].x, ballTrail[i + 1].y);
      }
      ctx.strokeStyle = "#FFD700";
      ctx.lineWidth = 3;
      ctx.stroke();
    }

    // ACCURACY
    if (frameConf.length > 0) {
      const avg = frameConf.reduce((a, b) => a + b, 0) / frameConf.length;

      confidenceHistory.push(avg);
      if (confidenceHistory.length > 15) confidenceHistory.shift();

      const smooth =
        confidenceHistory.reduce((a, b) => a + b, 0) / confidenceHistory.length;

      const accBox = document.getElementById("accuracyBox");
      if (accBox) {
        accBox.innerText = (smooth * 100).toFixed(1) + "%";
      }
    }

    // ✅ UI UPDATE (THIS WAS MISSING)
    const statsBox = document.getElementById("stats");
    const timelineBox = document.getElementById("timeline");

    if (statsBox && timelineBox) {
      statsBox.innerHTML = `
        <h3>📊 Analytics</h3>
        <p>Ball: ${stats.ball}</p>
        <p>Players: ${stats.person}</p>
        <p>Bat: ${stats.bat}</p>
      `;

      timelineBox.innerHTML = `
        <h3>⏱ Timeline</h3>
        <ul>${timeline.map(e => `<li>${e}</li>`).join("")}</ul>
      `;
    }

  } catch (err) {
    console.log("Error:", err);
  }

  setTimeout(detectFrame, 120);
}