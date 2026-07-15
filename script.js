/**
 * AI Driver Drowsiness Detection System
 * Author: Senior Full Stack Developer
 * Optimized Version for Custom HTML/CSS
 */

// ==========================================
// CONFIGURACIÓN
// ==========================================
const MODEL_URL = './model/model.json';
const METADATA_URL = './model/metadata.json';
const MAX_HISTORY_RECORDS = 20;
const DROWSINESS_THRESHOLD_MS = 3000; // 3 segundos para activar alarma

// ==========================================
// VARIABLES GLOBALES
// ==========================================
let model = null;
let webcamStream = null;
let isRealTimeActive = true;
let animationFrameId = null;

// Stats & History
const stats = {
    normalCount: 0,
    fatigueCount: 0,
    totalPredictions: 0
};
const historyLog = [];

// Alarma & Fatiga tracking
let fatigueStartTime = null;
let alarmAudioContext = null;
let alarmOscillator = null;
let isAlarmPlaying = false;

// FPS Counter
let lastFpsUpdateTime = 0;
let frameCount = 0;
let currentFps = 0;

// Elementos del DOM (Cache)
let elLoader, elDashboard, elWebcamContainer, elWebcam, elEstado;
let elLabelContainer, elCapturedFrame, elBtnCapture, elBtnRealtime;

// Elementos dinámicos creados por código para evitar errores de null
let elBarNormal, elPercentNormal, elBarFatigue, elPercentFatigue;
let elHistorialTable, elStatsNormal, elStatsFatigue, elStatsTotal;
let elCaptureResult, elFps, elDateTime, elRecomendacion, elBtnExport;

// ==========================================
// INICIALIZACIÓN
// ==========================================
document.addEventListener('DOMContentLoaded', () => {
    initDOMReferences();
    injectDynamicElements(); // Inyecta las estadísticas, historial y barras que faltan en el HTML
    initDateTimeClock();
    loadModel();
    setupEventListeners();
});

function initDOMReferences() {
    elLoader = document.getElementById('loader');
    elDashboard = document.querySelector('.dashboard');
    elWebcamContainer = document.getElementById('webcam-container');
    elEstado = document.getElementById('estado');
    elLabelContainer = document.getElementById('label-container');
    elCapturedFrame = document.getElementById('capturedFrame');
    elBtnCapture = document.getElementById('btnCapture');
    elBtnRealtime = document.getElementById('btnRealtime');
}

// ==========================================
// INYECCIÓN DINÁMICA DE ELEMENTOS FALTANTES
// ==========================================
function injectDynamicElements() {
    // 1. Inyectar barras de progreso dinámicas dentro de #label-container
    if (elLabelContainer) {
        elLabelContainer.innerHTML = `
            <div class="progress-wrapper" style="margin-bottom: 15px;">
                <div style="display:flex; justify-content:space-between; margin-bottom:5px; font-weight:500;">
                    <span>Normal</span>
                    <span id="percent-normal">0%</span>
                </div>
                <div style="width:100%; height:15px; background:rgba(255,255,255,0.1); border-radius:10px; overflow:hidden;">
                    <div id="bar-normal" style="width:0%; height:100%; background:#2ecc71; transition: width 0.2s ease;"></div>
                </div>
            </div>
            <div class="progress-wrapper">
                <div style="display:flex; justify-content:space-between; margin-bottom:5px; font-weight:500;">
                    <span>Fatiga</span>
                    <span id="percent-fatigue">0%</span>
                </div>
                <div style="width:100%; height:15px; background:rgba(255,255,255,0.1); border-radius:10px; overflow:hidden;">
                    <div id="bar-fatigue" style="width:0%; height:100%; background:#e74c3c; transition: width 0.2s ease;"></div>
                </div>
            </div>
        `;
        elBarNormal = document.getElementById('bar-normal');
        elPercentNormal = document.getElementById('percent-normal');
        elBarFatigue = document.getElementById('bar-fatigue');
        elPercentFatigue = document.getElementById('percent-fatigue');
    }

    // 2. Inyectar Panel de Estadísticas e Historial debajo de los Controles (Sección Derecha)
    const rightPanel = document.querySelector('.right-panel');
    if (rightPanel) {
        const statsCard = document.createElement('div');
        statsCard.className = 'card';
        statsCard.innerHTML = `
            <h2><i class="fa-solid fa-chart-simple"></i> Estadísticas y Reporte</h2>
            <div style="display:flex; justify-content:space-between; margin-bottom:15px; text-align:center;">
                <div><div style="font-size:18px; font-weight:bold; color:#2ecc71;" id="stats-normal">0</div><small>Normales</small></div>
                <div><div style="font-size:18px; font-weight:bold; color:#e74c3c;" id="stats-fatigue">0</div><small>Fatigas</small></div>
                <div><div style="font-size:18px; font-weight:bold; color:#00d4ff;" id="stats-total">0</div><small>Total</small></div>
            </div>
            <div id="recomendacion" style="text-align:center; font-weight:500; margin-bottom:15px; min-height:24px;">Esperando datos de conducción...</div>
            <button id="btnExport" style="background: linear-gradient(90deg, #3a7bd5, #3a6073); width:100%;">
                <i class="fa-solid fa-file-csv"></i> Exportar Historial CSV
            </button>
        `;
        rightPanel.appendChild(statsCard);

        const historyCard = document.createElement('div');
        historyCard.className = 'card';
        historyCard.style.maxHeight = '250px';
        historyCard.style.overflowY = 'auto';
        historyCard.innerHTML = `
            <h2><i class="fa-solid fa-history"></i> Últimos Registros</h2>
            <table style="width:100%; text-align:left; border-collapse:collapse; font-size:14px;">
                <thead>
                    <tr style="border-bottom:1px solid rgba(255,255,255,0.1); color:#9fb4c7;">
                        <th style="padding-bottom:5px;">Hora</th>
                        <th style="padding-bottom:5px;">Estado</th>
                        <th style="padding-bottom:5px;">Confianza</th>
                    </tr>
                </thead>
                <tbody id="historial-table-body">
                    </tbody>
            </table>
        `;
        rightPanel.appendChild(historyCard);

        elStatsNormal = document.getElementById('stats-normal');
        elStatsFatigue = document.getElementById('stats-fatigue');
        elStatsTotal = document.getElementById('stats-total');
        elRecomendacion = document.getElementById('recomendacion');
        elBtnExport = document.getElementById('btnExport');
        elHistorialTable = document.getElementById('historial-table-body');
    }

    // 3. Inyectar contenedor del resultado de Captura y FPS/Reloj en la cabecera
    const header = document.querySelector('header');
    if (header) {
        const infoDiv = document.createElement('div');
        infoDiv.style.textAlign = 'right';
        infoDiv.innerHTML = `
            <div id="date-time" style="font-weight: 500; font-size: 16px;">--/--/---- --:--:--</div>
            <div id="fps" style="color: #00d4ff; font-weight:bold; font-size: 14px; margin-top:5px;">FPS: --</div>
        `;
        header.appendChild(infoDiv);
        elDateTime = document.getElementById('date-time');
        elFps = document.getElementById('fps');
    }

    // Contenedor de texto de resultado de captura arriba del canvas
    if (elCapturedFrame) {
        const resultLabel = document.createElement('div');
        resultLabel.id = "capture-result";
        resultLabel.style.margin = "10px 0";
        resultLabel.style.fontWeight = "bold";
        resultLabel.style.textAlign = "center";
        resultLabel.textContent = "Sin captura activa";
        elCapturedFrame.parentNode.insertBefore(resultLabel, elCapturedFrame);
        elCaptureResult = document.getElementById('capture-result');
    }
}

function setupEventListeners() {
    if (elBtnCapture) elBtnCapture.addEventListener('click', captureAndAnalyzeFrame);
    if (elBtnRealtime) elBtnRealtime.addEventListener('click', resumeRealTimeAnalysis);
    if (elBtnExport) elBtnExport.addEventListener('click', exportHistoryToCSV);
}

// ==========================================
// CARGA DEL MODELO
// ==========================================
async function loadModel() {
    try {
        if (elLoader) elLoader.style.display = 'flex';
        if (elDashboard) elDashboard.style.display = 'none';

        // Cargamos el modelo utilizando Teachable Machine Image Library
        model = await tmImage.load(MODEL_URL, METADATA_URL);
        
        setTimeout(() => {
            if (elLoader) elLoader.style.display = 'none';
            if (elDashboard) elDashboard.style.display = 'block';
            initWebcam();
        }, 1000);
    } catch (error) {
        console.error("Error cargando el modelo de TensorFlow.js:", error);
        if (elEstado) {
            elEstado.textContent = "⚠️ ERROR AL CARGAR MODELO";
            elEstado.style.color = "#e74c3c";
        }
        alert("Error al inicializar el modelo. Asegúrate de tener los archivos model.json, metadata.json y weights.bin en tu carpeta './model/'");
    }
}

// ==========================================
// WEBCAM
// ==========================================
async function initWebcam() {
    try {
        elWebcam = document.createElement('video');
        elWebcam.setAttribute('autoplay', '');
        elWebcam.setAttribute('playsinline', '');
        elWebcam.style.width = '100%';
        elWebcam.style.borderRadius = '18px';
        elWebcam.style.border = '5px solid #00d4ff';
        elWebcam.style.boxShadow = '0 0 30px rgba(0,212,255,.4)';

        // Solicitar cámara
        webcamStream = await navigator.mediaDevices.getUserMedia({
            video: { width: 640, height: 480, facingMode: "user" },
            audio: false
        });

        elWebcam.srcObject = webcamStream;
        elWebcamContainer.appendChild(elWebcam);

        elWebcam.addEventListener('loadeddata', () => {
            elWebcam.play();
            lastFpsUpdateTime = performance.now();
            loopPredict();
        });

    } catch (err) {
        console.error("Error al acceder a la webcam: ", err);
        if (elEstado) {
            elEstado.textContent = "❌ SIN ACCESO A CÁMARA";
            elEstado.style.color = "#e74c3c";
        }
    }
}

// ==========================================
// PREDICCIÓN & BUCLE (LOOP)
// ==========================================
async function loopPredict() {
    if (!isRealTimeActive) return;

    calculateFPS();

    if (model && elWebcam && elWebcam.readyState === elWebcam.HAVE_ENOUGH_DATA) {
        const prediction = await model.predict(elWebcam);
        processPredictionResults(prediction);
    }

    animationFrameId = requestAnimationFrame(loopPredict);
}

function processPredictionResults(predictions) {
    const normalProb = predictions.find(p => p.className === 'Normal')?.probability ?? 0;
    const fatigueProb = predictions.find(p => p.className === 'Fatiga')?.probability ?? 0;

    // 1. Barras de confianza
    updateConfidenceBars(normalProb, fatigueProb);

    // 2. Clase dominante
    const currentStatus = normalProb > fatigueProb ? 'Normal' : 'Fatiga';
    const currentStatusProb = Math.max(normalProb, fatigueProb);

    // 3. Actualizar UI
    updateDriverStatusUI(currentStatus);

    // 4. Control de alarma
    handleFatigueLogic(currentStatus);

    // 5. Agregar a historial (cada 1.5s aproximadamente)
    pushToHistoryLog(currentStatus, currentStatusProb);

    // 6. Estadísticas globales
    updateGlobalStats(currentStatus);
}

// ==========================================
// INTERFAZ DE ESTADO & BARRAS
// ==========================================
function updateConfidenceBars(normalProb, fatigueProb) {
    const normalPct = Math.round(normalProb * 100);
    const fatiguePct = Math.round(fatigueProb * 100);

    if (elBarNormal && elPercentNormal) {
        elBarNormal.style.width = `${normalPct}%`;
        elPercentNormal.textContent = `${normalPct}%`;
    }
    if (elBarFatigue && elPercentFatigue) {
        elBarFatigue.style.width = `${fatiguePct}%`;
        elPercentFatigue.textContent = `${fatiguePct}%`;
    }
}

function updateDriverStatusUI(status) {
    if (!elEstado || !elRecomendacion) return;

    if (status === 'Normal') {
        elEstado.textContent = "🟢 NORMAL";
        elEstado.style.color = "#2ecc71";
        elRecomendacion.textContent = "Conductor atento";
        elRecomendacion.style.color = "#2ecc71";
    } else {
        elEstado.textContent = "🔴 FATIGA DETECTADA";
        elEstado.style.color = "#e74c3c";
        elRecomendacion.textContent = "Se recomienda detener el vehículo y descansar.";
        elRecomendacion.style.color = "#e74c3c";
    }
}

// ==========================================
// GESTIÓN DE ALARMA 
// ==========================================
function handleFatigueLogic(status) {
    if (status === 'Fatiga') {
        if (!fatigueStartTime) {
            fatigueStartTime = Date.now();
        } else {
            const duration = Date.now() - fatigueStartTime;
            if (duration >= DROWSINESS_THRESHOLD_MS) {
                triggerDrowsinessAlarm();
            }
        }
    } else {
        fatigueStartTime = null;
        stopDrowsinessAlarm();
    }
}

function triggerDrowsinessAlarm() {
    if (isAlarmPlaying) return;
    isAlarmPlaying = true;

    try {
        alarmAudioContext = new (window.AudioContext || window.webkitAudioContext)();
        alarmOscillator = alarmAudioContext.createOscillator();
        const gainNode = alarmAudioContext.createGain();

        alarmOscillator.type = 'sawtooth'; 
        alarmOscillator.frequency.setValueAtTime(880, alarmAudioContext.currentTime); 
        
        gainNode.gain.setValueAtTime(0.3, alarmAudioContext.currentTime);
        
        alarmOscillator.connect(gainNode);
        gainNode.connect(alarmAudioContext.destination);
        
        alarmOscillator.start();
    } catch (e) {
        console.error("No se pudo reproducir el tono de la alarma autónoma:", e);
    }
}

function stopDrowsinessAlarm() {
    if (!isAlarmPlaying) return;
    isAlarmPlaying = false;

    try {
        if (alarmOscillator) {
            alarmOscillator.stop();
            alarmOscillator.disconnect();
            alarmOscillator = null;
        }
        if (alarmAudioContext && alarmAudioContext.state !== 'closed') {
            alarmAudioContext.close();
            alarmAudioContext = null;
        }
    } catch (e) {
        console.error("Error al apagar los osciladores de sonido:", e);
    }
}

// ==========================================
// HISTORIAL Y ESTADÍSTICAS
// ==========================================
let lastLoggedTime = 0;

function pushToHistoryLog(status, probability) {
    const now = Date.now();
    if (now - lastLoggedTime < 1500) return; 
    lastLoggedTime = now;

    const timeStr = new Date().toLocaleTimeString();
    const pctStr = `${Math.round(probability * 100)}%`;

    const record = {
        time: timeStr,
        status: status,
        percentage: pctStr
    };

    historyLog.unshift(record);

    if (historyLog.length > MAX_HISTORY_RECORDS) {
        historyLog.pop();
    }

    renderHistoryUI();
}

function renderHistoryUI() {
    if (!elHistorialTable) return;
    elHistorialTable.innerHTML = '';
    
    historyLog.forEach(record => {
        const tr = document.createElement('tr');
        tr.style.borderBottom = '1px solid rgba(255,255,255,0.05)';
        
        const tdTime = document.createElement('td');
        tdTime.style.padding = '6px 0';
        tdTime.textContent = record.time;
        
        const tdStatus = document.createElement('td');
        tdStatus.style.padding = '6px 0';
        tdStatus.style.fontWeight = 'bold';
        tdStatus.style.color = record.status.includes('Normal') ? '#2ecc71' : '#e74c3c';
        tdStatus.textContent = record.status;
        
        const tdPct = document.createElement('td');
        tdPct.style.padding = '6px 0';
        tdPct.textContent = record.percentage;
        
        tr.appendChild(tdTime);
        tr.appendChild(tdStatus);
        tr.appendChild(tdPct);
        elHistorialTable.appendChild(tr);
    });
}

function updateGlobalStats(status) {
    stats.totalPredictions++;
    if (status === 'Normal') {
        stats.normalCount++;
    } else {
        stats.fatigueCount++;
    }

    if (elStatsNormal) elStatsNormal.textContent = stats.normalCount;
    if (elStatsFatigue) elStatsFatigue.textContent = stats.fatigueCount;
    if (elStatsTotal) elStatsTotal.textContent = stats.totalPredictions;
}

// ==========================================
// ANALIZAR FRAME ESTÁTICO
// ==========================================
async function captureAndAnalyzeFrame() {
    if (!elWebcam || !elCapturedFrame) return;

    isRealTimeActive = false;
    if (animationFrameId) {
        cancelAnimationFrame(animationFrameId);
    }
    stopDrowsinessAlarm();

    const ctx = elCapturedFrame.getContext('2d');
    
    // Configurar dimensiones
    elCapturedFrame.width = elWebcam.videoWidth;
    elCapturedFrame.height = elWebcam.videoHeight;
    
    // Dibujar captura
    ctx.drawImage(elWebcam, 0, 0, elCapturedFrame.width, elCapturedFrame.height);

    try {
        const predictions = await model.predict(elCapturedFrame);
        const normalProb = predictions.find(p => p.className === 'Normal')?.probability ?? 0;
        const fatigueProb = predictions.find(p => p.className === 'Fatiga')?.probability ?? 0;

        const finalClass = normalProb > fatigueProb ? 'Normal' : 'Fatiga';
        const finalProb = Math.max(normalProb, fatigueProb);
        const finalPct = Math.round(finalProb * 100);

        if (elCaptureResult) {
            elCaptureResult.innerHTML = `Captura: <span style="color: ${finalClass === 'Normal' ? '#2ecc71' : '#e74c3c'}">${finalClass.toUpperCase()} (${finalPct}%)</span>`;
        }

        pushToHistoryLog(`Captura (${finalClass})`, finalProb);
        updateGlobalStats(finalClass);

    } catch (e) {
        console.error("Error al analizar el frame capturado: ", e);
    }
}

function resumeRealTimeAnalysis() {
    if (isRealTimeActive) return;
    
    isRealTimeActive = true;
    if (elCaptureResult) {
        elCaptureResult.textContent = "Modo Tiempo Real Activo";
        elCaptureResult.style.color = "#00d4ff";
    }
    
    lastFpsUpdateTime = performance.now();
    loopPredict();
}

// ==========================================
// EXPORTAR CSV
// ==========================================
function exportHistoryToCSV() {
    if (historyLog.length === 0) {
        alert("El historial está vacío.");
        return;
    }

    let csvContent = "data:text/csv;charset=utf-8,";
    csvContent += "Hora,Estado Detectado,Porcentaje Confianza\n";

    historyLog.forEach(record => {
        csvContent += `"${record.time}","${record.status}","${record.percentage}"\n`;
    });

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `AI_Drowsiness_Log.csv`);
    document.body.appendChild(link);

    link.click();
    document.body.removeChild(link);
}

// ==========================================
// UTILIDADES (FPS & CLOCK)
// ==========================================
function calculateFPS() {
    const now = performance.now();
    frameCount++;

    if (now - lastFpsUpdateTime >= 1000) {
        currentFps = Math.round((frameCount * 1000) / (now - lastFpsUpdateTime));
        if (elFps) {
            elFps.textContent = `FPS: ${currentFps}`;
        }
        frameCount = 0;
        lastFpsUpdateTime = now;
    }
}

function initDateTimeClock() {
    const updateClock = () => {
        const now = new Date();
        const formattedDate = now.toLocaleDateString();
        const formattedTime = now.toLocaleTimeString();
        if (elDateTime) {
            elDateTime.textContent = `${formattedDate} - ${formattedTime}`;
        }
    };
    updateClock();
    setInterval(updateClock, 1000);
}