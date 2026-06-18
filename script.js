const video = document.getElementById('webcam');
const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const statusText = document.getElementById('status');
const fpsText = document.getElementById('fps');
const bodyCountText = document.getElementById('bodyCount');
const loader = document.getElementById('loader');
const videoContainer = document.getElementById('videoContainer');
const toggleBtn = document.getElementById('toggleCamera');

let net = null;
let isDetecting = false;
let lastTime = 0;

// Load PoseNet model
async function loadModel() {
    statusText.innerText = "LOADING CORE...";
    try {
        net = await posenet.load({
            architecture: 'MobileNetV1',
            outputStride: 16,
            inputResolution: { width: 640, height: 480 },
            multiplier: 0.75
        });
        statusText.innerText = "CORE ONLINE";
        loader.style.display = 'none';
        videoContainer.style.display = 'block';
    } catch (err) {
        statusText.innerText = "CORE ERROR";
        console.error(err);
    }
}

// Setup Webcam
async function setupWebcam() {
    try {
        const stream = await navigator.mediaDevices.getUserMedia({
            video: { width: 640, height: 480 },
            audio: false
        });
        video.srcObject = stream;
        return new Promise((resolve) => {
            video.onloadedmetadata = () => {
                canvas.width = video.videoWidth;
                canvas.height = video.videoHeight;
                resolve();
            };
        });
    } catch (err) {
        statusText.innerText = "CAM ERROR";
        throw err;
    }
}

function drawKeypoints(keypoints, minConfidence, ctx, scale = 1) {
    keypoints.forEach(keypoint => {
        if (keypoint.score >= minConfidence) {
            const { y, x } = keypoint.position;
            
            // Draw joint
            ctx.beginPath();
            ctx.arc(x * scale, y * scale, 5, 0, 2 * Math.PI);
            ctx.fillStyle = '#ff00ff';
            ctx.shadowBlur = 15;
            ctx.shadowColor = '#ff00ff';
            ctx.fill();
            
            // Draw heat aura
            ctx.beginPath();
            ctx.arc(x * scale, y * scale, 15, 0, 2 * Math.PI);
            ctx.fillStyle = 'rgba(255, 0, 255, 0.2)';
            ctx.fill();
        }
    });
}

function drawSkeleton(keypoints, minConfidence, ctx, scale = 1) {
    const adjacentKeyPoints = posenet.getAdjacentKeyPoints(keypoints, minConfidence);

    adjacentKeyPoints.forEach((keypoints) => {
        ctx.beginPath();
        ctx.moveTo(keypoints[0].position.x * scale, keypoints[0].position.y * scale);
        ctx.lineTo(keypoints[1].position.x * scale, keypoints[1].position.y * scale);
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#00f2ff';
        ctx.shadowBlur = 10;
        ctx.shadowColor = '#00f2ff';
        ctx.stroke();
    });
}

// Detect Humans
async function detect() {
    if (!isDetecting) return;

    const now = performance.now();
    const fps = 1000 / (now - lastTime);
    lastTime = now;
    fpsText.innerText = Math.round(fps);

    // Multi-person pose estimation
    const poses = await net.estimateMultiplePoses(video, {
        flipHorizontal: false,
        maxDetections: 5,
        scoreThreshold: 0.5,
        nmsRadius: 20
    });

    bodyCountText.innerText = poses.length;
    
    // Clear canvas
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    
    // Apply "Thermal/Heat" filter effect via canvas
    ctx.globalCompositeOperation = 'screen';

    poses.forEach(pose => {
        if (pose.score > 0.15) {
            drawSkeleton(pose.keypoints, 0.5, ctx);
            drawKeypoints(pose.keypoints, 0.5, ctx);
            
            // Draw a bounding box for "Human Detection"
            const minX = Math.min(...pose.keypoints.map(k => k.position.x));
            const maxX = Math.max(...pose.keypoints.map(k => k.position.x));
            const minY = Math.min(...pose.keypoints.map(k => k.position.y));
            const maxY = Math.max(...pose.keypoints.map(k => k.position.y));
            
            ctx.strokeStyle = 'rgba(255, 0, 255, 0.5)';
            ctx.setLineDash([5, 5]);
            ctx.strokeRect(minX - 10, minY - 10, (maxX - minX) + 20, (maxY - minY) + 20);
            ctx.setLineDash([]);
            
            // Label
            ctx.fillStyle = '#ff00ff';
            ctx.font = '12px monospace';
            ctx.fillText(`SUBJECT_DETECTED: ${Math.round(pose.score * 100)}%`, minX - 10, minY - 20);
        }
    });

    requestAnimationFrame(detect);
}

toggleBtn.addEventListener('click', async () => {
    if (!net) return;
    
    if (!isDetecting) {
        try {
            await setupWebcam();
            isDetecting = true;
            toggleBtn.innerText = "TERMINATE SCAN";
            toggleBtn.style.borderColor = "#00f2ff";
            toggleBtn.style.color = "#00f2ff";
            statusText.innerText = "SCANNING...";
            detect();
        } catch (err) {
            console.error(err);
        }
    } else {
        isDetecting = false;
        const stream = video.srcObject;
        if (stream) {
            const tracks = stream.getTracks();
            tracks.forEach(track => track.stop());
        }
        video.srcObject = null;
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        toggleBtn.innerText = "START HUMAN SCAN";
        toggleBtn.style.borderColor = "#ff00ff";
        toggleBtn.style.color = "#ff00ff";
        statusText.innerText = "READY";
        fpsText.innerText = "--";
        bodyCountText.innerText = "0";
    }
});

// Start initialization
loadModel();
