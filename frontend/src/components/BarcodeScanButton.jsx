import { useState, useEffect, useRef } from 'react'
import { ScanLine, X, Camera } from 'lucide-react'

// Lab reagent barcodes are Code128/GS1-128 (see backend's _parse_gs1_128);
// plain consumer-style products carry EAN/UPC. No 2D formats — the backend
// has no parsing path for those and they'd cost decode time for nothing.
function buildHints(BarcodeFormat, DecodeHintType) {
  const hints = new Map()
  hints.set(DecodeHintType.POSSIBLE_FORMATS, [
    BarcodeFormat.CODE_128, BarcodeFormat.EAN_13, BarcodeFormat.EAN_8,
    BarcodeFormat.UPC_A, BarcodeFormat.UPC_E,
  ])
  hints.set(DecodeHintType.TRY_HARDER, true)
  return hints
}

let cameraSupported = null
async function hasCamera() {
  if (cameraSupported !== null) return cameraSupported
  try {
    const devices = await navigator.mediaDevices?.enumerateDevices()
    cameraSupported = !!devices?.some(d => d.kind === 'videoinput')
  } catch { cameraSupported = false }
  return cameraSupported
}

/** Camera barcode scan button — only renders if this device actually has a
 * camera (phones do, most desktops/laptops without a webcam don't). On a PC
 * with a USB handheld scanner, that scanner types into the text field like a
 * keyboard instead — no button needed there, same field handles both.
 *
 * Full-screen video + a purely visual guide frame (not an actual crop): the
 * decoder reads the whole camera frame, so the barcode doesn't need to fill
 * a small on-screen box exactly. That box forced users to hold the phone too
 * close to focus — full-frame decoding lets them hold it at a comfortable,
 * in-focus distance instead. Same approach already used in foodflow. */
export function BarcodeScanButton({ onScan }) {
  const [supported, setSupported] = useState(false)
  const [scanning, setScanning] = useState(false)
  const [error, setError] = useState('')
  const [capturing, setCapturing] = useState(false)
  const videoRef = useRef(null)
  const controlsRef = useRef(null)
  const zxingRef = useRef(null)

  useEffect(() => { hasCamera().then(setSupported) }, [])

  useEffect(() => {
    if (!scanning) return
    let cancelled = false
    setError('')
    Promise.all([import('@zxing/browser'), import('@zxing/library')]).then(
      ([browserLib, zxingLib]) => {
      if (cancelled) return
      const { BrowserMultiFormatReader } = browserLib
      const { NotFoundException, ChecksumException, FormatException, BarcodeFormat, DecodeHintType } = zxingLib
      zxingRef.current = { browserLib, zxingLib }
      const hints = buildHints(BarcodeFormat, DecodeHintType)
      const reader = new BrowserMultiFormatReader(hints)
      reader.decodeFromConstraints(
        {
          video: {
            facingMode: 'environment',
            width: { ideal: 1280 }, height: { ideal: 720 },
          },
        },
        videoRef.current,
        (result, err) => {
          if (result && !cancelled) {
            cancelled = true
            controlsRef.current?.stop()
            onScan(result.getText())
            setScanning(false)
            return
          }
          if (err && !(err instanceof NotFoundException) && !(err instanceof ChecksumException) && !(err instanceof FormatException)) {
            // Not a normal "nothing in this frame yet" miss — the scan loop
            // likely just tore itself down silently. Surface it so this
            // isn't invisible, and point at the manual fallback.
            console.error('[BarcodeScanButton] scan loop error:', err)
            if (!cancelled) setError('Scanner stopped — try Capture instead.')
          }
        }
      ).then(controls => { controlsRef.current = controls })
        .catch(() => { if (!cancelled) { setError('Could not start the camera.'); setScanning(false) } })
    })
    return () => {
      cancelled = true
      controlsRef.current?.stop()
      controlsRef.current = null
    }
  }, [scanning])

  const handleCapture = async () => {
    const video = videoRef.current
    const loaded = zxingRef.current
    if (!video || !video.videoWidth || !loaded) return
    setCapturing(true)
    try {
      const { BrowserMultiFormatReader } = loaded.browserLib
      const { BarcodeFormat, DecodeHintType } = loaded.zxingLib
      const canvas = document.createElement('canvas')
      canvas.width = video.videoWidth
      canvas.height = video.videoHeight
      canvas.getContext('2d').drawImage(video, 0, 0)
      const reader = new BrowserMultiFormatReader(buildHints(BarcodeFormat, DecodeHintType))
      const result = reader.decodeFromCanvas(canvas)
      controlsRef.current?.stop()
      onScan(result.getText())
      setScanning(false)
    } catch {
      setError('No barcode found in that frame — reposition and try again.')
    } finally {
      setCapturing(false)
    }
  }

  if (!supported) return null

  return (
    <>
      <button type="button" className="btn btn-sm" onClick={() => setScanning(true)} title="Scan barcode">
        <ScanLine size={13} /> Scan
      </button>
      {scanning && (
        <div className="barcode-scan-overlay">
          <video ref={videoRef} className="barcode-scan-video" muted playsInline />
          <div className="barcode-scan-frame" />
          <div className="barcode-scan-hint">{error || 'Hold the barcode anywhere in view — no need to get close'}</div>
          <button className="barcode-scan-capture" onClick={handleCapture} disabled={capturing}>
            <Camera size={16} /> {capturing ? 'Reading…' : 'Capture'}
          </button>
          <button className="barcode-scan-cancel" onClick={() => setScanning(false)}>
            <X size={16} /> Cancel
          </button>
        </div>
      )}
    </>
  )
}
