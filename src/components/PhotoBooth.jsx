import { useState, useRef, useEffect, useCallback } from 'react'
import './PhotoBooth.css'

// Assets หน้า Home / Frame
import layer1 from '../assets/layer1.PNG'
import layer2 from '../assets/layer2.PNG'
import layer3 from '../assets/layer3.PNG'
import frame1x3 from '../assets/frame1x3.PNG'

// Sticker PNG
import sticker1 from '../assets/sticker1.PNG'
import sticker2 from '../assets/sticker2.PNG'
import sticker3 from '../assets/sticker3.PNG'
import sticker4 from '../assets/sticker4.PNG'

const STEP = {
  HOME: 'HOME',
  FRAME: 'FRAME',
  CAMERA: 'CAMERA',
  EDIT: 'EDIT',
  RESULT: 'RESULT',
}

const FILTERS = [
  { id: 'none', label: 'Normal', css: 'none' },
  { id: 'grayscale', label: 'Grayscale', css: 'grayscale(1)' },
]

const STICKERS = [
  { id: 'sticker1', src: sticker1, label: 'Sticker 1' },
  { id: 'sticker2', src: sticker2, label: 'Sticker 2' },
  { id: 'sticker3', src: sticker3, label: 'Sticker 3' },
  { id: 'sticker4', src: sticker4, label: 'Sticker 4' },
]

const COUNTDOWN_OPTIONS = [0, 3, 5]

const FRAMES = [
  {
    id: 'single',
    label: 'Single Photo',
    shots: 1,
    overlay: null,
    size: { width: 1200, height: 1600 },
    slots: [{ x: 0, y: 0, w: 1200, h: 1600 }],
  },
  {
    id: 'strip3',
    label: '3-Photo Strip',
    shots: 3,
    overlay: frame1x3,
    size: { width: 2000, height: 6000 },
    slots: [
      { x: 195, y: 395, w: 1640, h: 1330 },
      { x: 195, y: 2065, w: 1640, h: 1330 },
      { x: 195, y: 3740, w: 1640, h: 1330 },
    ],
  },
  {
    id: 'grid4',
    label: '4 Grid (2x2)',
    shots: 4,
    overlay: null,
    size: { width: 1600, height: 1600 },
    slots: [
      { x: 0, y: 0, w: 792, h: 792 },
      { x: 808, y: 0, w: 792, h: 792 },
      { x: 0, y: 808, w: 792, h: 792 },
      { x: 808, y: 808, w: 792, h: 792 },
    ],
  },
]

function drawCoverImage(ctx, img, x, y, w, h) {
  const imgRatio = img.width / img.height
  const boxRatio = w / h

  let drawW
  let drawH
  let dx
  let dy

  if (imgRatio > boxRatio) {
    drawH = h
    drawW = h * imgRatio
    dx = x - (drawW - w) / 2
    dy = y
  } else {
    drawW = w
    drawH = w / imgRatio
    dx = x
    dy = y - (drawH - h) / 2
  }

  ctx.save()
  ctx.beginPath()
  ctx.rect(x, y, w, h)
  ctx.clip()
  ctx.drawImage(img, dx, dy, drawW, drawH)
  ctx.restore()
}

function toPercentSlots(frame) {
  return frame.slots.map((slot) => ({
    left: `${(slot.x / frame.size.width) * 100}%`,
    top: `${(slot.y / frame.size.height) * 100}%`,
    width: `${(slot.w / frame.size.width) * 100}%`,
    height: `${(slot.h / frame.size.height) * 100}%`,
  }))
}

export default function PhotoBooth() {
  const [step, setStep] = useState(STEP.HOME)
  const [frameId, setFrameId] = useState('strip3')
  const [photos, setPhotos] = useState([])
  const [countdownSec, setCountdownSec] = useState(3)
  const [countNow, setCountNow] = useState(null)
  const [busy, setBusy] = useState(false)
  const [flash, setFlash] = useState(false)

  const [filter, setFilter] = useState('none')
  const [stickers, setStickers] = useState([])
  const [selectedStickerId, setSelectedStickerId] = useState(null)
  const [frameColor, setFrameColor] = useState('#ffffff')
  const [finalUrl, setFinalUrl] = useState(null)

  const videoRef = useRef(null)
  const streamRef = useRef(null)
  const canvasRef = useRef(null)
  const dragRef = useRef(null)
  const baseImgRef = useRef(null)
  const stickerImgMapRef = useRef({})

  const frame = FRAMES.find((f) => f.id === frameId)
  const previewSlots = frame ? toPercentSlots(frame) : []
  const requiredShots = frame ? frame.shots : 1

  useEffect(() => {
    STICKERS.forEach((sticker) => {
      const img = new Image()
      img.src = sticker.src
      stickerImgMapRef.current[sticker.src] = img
    })
  }, [])

  const stopCam = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop())
      streamRef.current = null
    }
  }, [])

  const startCam = useCallback(async () => {
    stopCam()
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user' },
        audio: false,
      })
      streamRef.current = stream
      if (videoRef.current) {
        videoRef.current.srcObject = stream
      }
    } catch (err) {
      alert('Camera error: ' + err.message)
    }
  }, [stopCam])

  useEffect(() => {
    if (step === STEP.CAMERA) {
      startCam()
    } else {
      stopCam()
    }
  }, [step, startCam, stopCam])

  useEffect(() => {
    if (step === STEP.CAMERA && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current
    }
  }, [photos.length, step])

  useEffect(() => {
    return () => stopCam()
  }, [stopCam])

  const doCountdown = (sec) =>
    new Promise((resolve) => {
      if (sec === 0) {
        resolve()
        return
      }

      let n = sec
      setCountNow(n)

      const timer = setInterval(() => {
        n -= 1
        if (n > 0) {
          setCountNow(n)
        } else {
          clearInterval(timer)
          setCountNow(null)
          resolve()
        }
      }, 1000)
    })

  const capture = async () => {
    if (busy) return

    const video = videoRef.current
    if (!video || !video.videoWidth || !video.videoHeight) return

    setBusy(true)
    await doCountdown(countdownSec)

    const canvas = document.createElement('canvas')
    canvas.width = video.videoWidth
    canvas.height = video.videoHeight
    const ctx = canvas.getContext('2d')

    ctx.translate(canvas.width, 0)
    ctx.scale(-1, 1)
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height)

    const url = canvas.toDataURL('image/png')

    setFlash(true)
    setTimeout(() => setFlash(false), 250)

    setPhotos((prev) => {
      const next = [...prev, url]
      if (next.length >= requiredShots) {
        setTimeout(() => {
          stopCam()
          setStep(STEP.EDIT)
        }, 200)
      }
      return next
    })

    setBusy(false)
  }

  useEffect(() => {
    if (step !== STEP.EDIT || !frame || photos.length !== requiredShots) return

    const loadImage = (src) =>
      new Promise((resolve, reject) => {
        const img = new Image()
        img.onload = () => resolve(img)
        img.onerror = reject
        img.src = src
      })

    Promise.all([
      ...photos.map(loadImage),
      frame.overlay ? loadImage(frame.overlay) : Promise.resolve(null),
    ])
      .then((results) => {
        const photoImgs = results.slice(0, photos.length)
        const overlayImg = results[results.length - 1]

        const canvas = document.createElement('canvas')
        canvas.width = frame.size.width
        canvas.height = frame.size.height
        const ctx = canvas.getContext('2d')

        ctx.fillStyle = '#ffffff'
        ctx.fillRect(0, 0, canvas.width, canvas.height)

        photoImgs.forEach((img, i) => {
          const s = frame.slots[i]
          if (s) drawCoverImage(ctx, img, s.x, s.y, s.w, s.h)
        })

        if (overlayImg) {
          ctx.drawImage(overlayImg, 0, 0, canvas.width, canvas.height)
        }

        const finalImg = new Image()
        finalImg.onload = () => {
          baseImgRef.current = finalImg
          renderCanvas(false)
        }
        finalImg.src = canvas.toDataURL('image/png')
      })
      .catch((err) => {
        console.error(err)
      })
  }, [step, frame, photos, requiredShots])

  const renderCanvas = useCallback(
    (withSelection = true) => {
      const base = baseImgRef.current
      const canvas = canvasRef.current
      if (!base || !canvas) return

      const border = 16
      canvas.width = base.width + border * 2
      canvas.height = base.height + border * 2

      const ctx = canvas.getContext('2d')
      ctx.clearRect(0, 0, canvas.width, canvas.height)

      ctx.fillStyle = frameColor
      ctx.fillRect(0, 0, canvas.width, canvas.height)

      ctx.save()
      ctx.filter = FILTERS.find((f) => f.id === filter)?.css || 'none'
      ctx.drawImage(base, border, border)
      ctx.restore()

      stickers.forEach((s) => {
        const img = stickerImgMapRef.current[s.src]
        if (!img) return

        ctx.drawImage(
          img,
          s.x - s.width / 2,
          s.y - s.height / 2,
          s.width,
          s.height
        )

        if (withSelection && selectedStickerId === s.id) {
          ctx.strokeStyle = '#00bcd4'
          ctx.lineWidth = 6
          ctx.strokeRect(
            s.x - s.width / 2,
            s.y - s.height / 2,
            s.width,
            s.height
          )
        }
      })
    },
    [filter, frameColor, stickers, selectedStickerId]
  )

  useEffect(() => {
    renderCanvas(true)
  }, [renderCanvas])

  const getCanvasPos = (e) => {
    const canvas = canvasRef.current
    const rect = canvas.getBoundingClientRect()
    const scaleX = canvas.width / rect.width
    const scaleY = canvas.height / rect.height
    const clientX = e.touches ? e.touches[0].clientX : e.clientX
    const clientY = e.touches ? e.touches[0].clientY : e.clientY

    return {
      x: (clientX - rect.left) * scaleX,
      y: (clientY - rect.top) * scaleY,
    }
  }

  const addSticker = (sticker) => {
    const canvas = canvasRef.current
    if (!canvas) return

    const newSticker = {
      id: Date.now() + Math.random(),
      src: sticker.src,
      width: 600,
      height: 600,
      x: canvas.width / 2,
      y: canvas.height / 2,
    }

    setStickers((prev) => [...prev, newSticker])
    setSelectedStickerId(newSticker.id)
  }

  const onDown = (e) => {
    const { x, y } = getCanvasPos(e)

    for (let i = stickers.length - 1; i >= 0; i--) {
      const s = stickers[i]
      const left = s.x - s.width / 2
      const right = s.x + s.width / 2
      const top = s.y - s.height / 2
      const bottom = s.y + s.height / 2

      if (x >= left && x <= right && y >= top && y <= bottom) {
        dragRef.current = { id: s.id, dx: x - s.x, dy: y - s.y }
        setSelectedStickerId(s.id)
        return
      }
    }

    setSelectedStickerId(null)
  }

  const onMove = (e) => {
    if (!dragRef.current) return
    const { x, y } = getCanvasPos(e)
    const d = dragRef.current

    setStickers((prev) =>
      prev.map((s) =>
        s.id === d.id ? { ...s, x: x - d.dx, y: y - d.dy } : s
      )
    )
  }

  const onUp = () => {
    dragRef.current = null
  }

  const updateSelectedStickerSize = (size) => {
    setStickers((prev) =>
      prev.map((s) =>
        s.id === selectedStickerId
          ? { ...s, width: size, height: size }
          : s
      )
    )
  }

  const removeSelectedSticker = () => {
    if (!selectedStickerId) return
    setStickers((prev) => prev.filter((s) => s.id !== selectedStickerId))
    setSelectedStickerId(null)
  }

  const finish = () => {
    if (!canvasRef.current) return
    renderCanvas(false)
    setFinalUrl(canvasRef.current.toDataURL('image/png'))
    renderCanvas(true)
    setStep(STEP.RESULT)
  }

  const retake = () => {
    setPhotos([])
    setStickers([])
    setSelectedStickerId(null)
    setFinalUrl(null)
    baseImgRef.current = null
    setStep(STEP.CAMERA)
  }

  const restart = () => {
    setPhotos([])
    setFrameId('strip3')
    setStickers([])
    setSelectedStickerId(null)
    setFilter('none')
    setFrameColor('#ffffff')
    setFinalUrl(null)
    baseImgRef.current = null
    setStep(STEP.HOME)
  }

  const download = () => {
    if (!finalUrl) return
    const a = document.createElement('a')
    a.href = finalUrl
    a.download = `photobooth_${Date.now()}.png`
    a.click()
  }

  const selectedSticker = stickers.find((s) => s.id === selectedStickerId)

  return (
    <div className="pb-wrap">
      {step !== STEP.HOME && <h1 className="pb-title"></h1>}

      {step === STEP.HOME && (
        <div className="pb-home">
          <div
            className="pb-home-stage"
            onClick={() => setStep(STEP.FRAME)}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') setStep(STEP.FRAME)
            }}
          >
            <img src={layer3} alt="" className="pb-layer pb-layer3" />
            <img src={layer2} alt="" className="pb-layer pb-layer2" />
            <img src={layer1} alt="" className="pb-layer pb-layer1" />
          </div>
        </div>
      )}

      {step === STEP.FRAME && (
        <div className="pb-card">
          <h2>Select Frame</h2>

          <div className="pb-frame-grid">
            {FRAMES.map((f) => (
              <div
                key={f.id}
                className={`pb-frame-opt ${frameId === f.id ? 'active' : ''}`}
                onClick={() => setFrameId(f.id)}
              >
                {f.overlay ? (
                  <img src={f.overlay} alt={f.label} className="pb-frame-preview" />
                ) : (
                  <div className="pb-frame-fallback">{f.label}</div>
                )}
                <p>{f.label}</p>
              </div>
            ))}
          </div>

          <div className="pb-row" style={{ gap: '10px', marginTop: '20px' }}>
            <button className="secondary" onClick={() => setStep(STEP.HOME)}>
              Back
            </button>
            <button onClick={() => setStep(STEP.CAMERA)}>Start Shooting</button>
          </div>
        </div>
      )}

      {step === STEP.CAMERA && frame && (
        <div className="pb-camera-page">
          <div className="pb-frame-stage-wrap">
            <div
              className="pb-frame-stage"
              style={{ aspectRatio: `${frame.size.width} / ${frame.size.height}` }}
            >
              {previewSlots.map((slot, i) => {
                const isTaken = i < photos.length
                const isCurrent = i === photos.length

                return (
                  <div
                    key={i}
                    className={`pb-slot ${isTaken ? 'taken' : ''} ${isCurrent ? 'current' : ''}`}
                    style={slot}
                  >
                    {isTaken && (
                      <img src={photos[i]} alt="" className="pb-slot-image" />
                    )}

                    {isCurrent && (
                      <video
                        ref={videoRef}
                        autoPlay
                        playsInline
                        muted
                        className="pb-slot-video"
                        style={{ transform: 'scaleX(-1)' }}
                      />
                    )}

                    {!isTaken && !isCurrent && (
                      <div className="pb-slot-placeholder">{i + 1}</div>
                    )}
                  </div>
                )
              })}

              {frame.overlay && (
                <img src={frame.overlay} alt="" className="pb-stage-overlay" />
              )}

              {countNow !== null && <div className="pb-countdown">{countNow}</div>}
              {flash && <div className="pb-flash" />}
            </div>
          </div>

          <div className="pb-countdown-select">
            <span className="pb-countdown-label">Timer</span>
            <div className="pb-pill-group">
              {COUNTDOWN_OPTIONS.map((sec) => (
                <button
                  key={sec}
                  className={`pb-pill ${countdownSec === sec ? 'active' : ''}`}
                  onClick={() => setCountdownSec(sec)}
                >
                  {sec === 0 ? 'Off' : `${sec}s`}
                </button>
              ))}
            </div>
          </div>

          <div className="pb-cam-controls">
            <button className="pb-back-btn" onClick={() => setStep(STEP.FRAME)}>
              Back
            </button>
            <button className="pb-capture-btn" onClick={capture} disabled={busy}>
              Capture
            </button>
          </div>
        </div>
      )}

      {step === STEP.EDIT && (
        <div className="pb-edit-page">
          <div className="pb-edit-left">
            <div className="pb-preview-card">
              <div className="pb-preview-header">
                <h2>Edit Photo</h2>
                <p>Tap sticker to add and drag to move</p>
              </div>

              <div className="pb-edit-preview-frame">
                <canvas
                  ref={canvasRef}
                  className="pb-edit-canvas"
                  onMouseDown={onDown}
                  onMouseMove={onMove}
                  onMouseUp={onUp}
                  onMouseLeave={onUp}
                  onTouchStart={onDown}
                  onTouchMove={onMove}
                  onTouchEnd={onUp}
                />
              </div>
            </div>
          </div>

          <div className="pb-edit-right">
            <div className="pb-editor-panel">
              <div className="pb-tool-block">
                <h3>Filter</h3>
                <div className="pb-chip-group">
                  {FILTERS.map((f) => (
                    <button
                      key={f.id}
                      className={`pb-chip ${filter === f.id ? 'active' : ''}`}
                      onClick={() => setFilter(f.id)}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="pb-tool-block">
                <h3>Stickers</h3>
                <div className="pb-sticker-grid">
                  {STICKERS.map((sticker) => (
                    <button
                      key={sticker.id}
                      className="pb-sticker-btn"
                      onClick={() => addSticker(sticker)}
                    >
                      <img
                        src={sticker.src}
                        alt={sticker.label}
                        className="pb-sticker-thumb"
                      />
                    </button>
                  ))}
                </div>
              </div>

              <div className="pb-tool-block">
                <h3>Sticker Size</h3>
                <div className="pb-size-control">
                  <input
                    type="range"
                    min="500"
                    max="1500"
                    step="10"
                    disabled={!selectedStickerId}
                    value={selectedSticker?.width || 320}
                    onChange={(e) =>
                      updateSelectedStickerSize(Number(e.target.value))
                    }
                  />
                  <span className="pb-size-value">
                    {selectedSticker ? `${selectedSticker.width}px` : '-'}
                  </span>
                </div>

                <div style={{ marginTop: '12px' }}>
                  <button
                    className="pb-secondary-btn"
                    onClick={removeSelectedSticker}
                    disabled={!selectedStickerId}
                  >
                    Remove Sticker
                  </button>
                </div>
              </div>

              <div className="pb-tool-block">
                <h3>Frame Color</h3>
                <div className="pb-color-row">
                  <input
                    type="color"
                    value={frameColor}
                    onChange={(e) => setFrameColor(e.target.value)}
                    className="pb-color-input"
                  />
                  <span className="pb-color-code">{frameColor}</span>
                </div>
              </div>

              <div className="pb-edit-actions">
                <button className="pb-primary-btn" onClick={finish}>
                  Done
                </button>
                <button className="pb-secondary-btn" onClick={retake}>
                  Retake
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {step === STEP.RESULT && (
        <div className="pb-card">
          <h2>Finished!</h2>
          <img src={finalUrl} alt="result" className="pb-result-img" />
          <div className="pb-row">
            <button onClick={download}>Save Photo</button>
            <button className="secondary" onClick={restart}>
              Start Over
            </button>
          </div>
        </div>
      )}
    </div>
  )
}