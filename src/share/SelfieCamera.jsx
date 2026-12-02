// In-app selfie camera. The preview is mirrored, like looking in a mirror,
// but the photo it saves is the right way round, so a product held up to
// the camera has readable text (brand names can be tagged when shared).
//
// Front camera by default, with a flip button. If the camera can't be used
// (no permission, unsupported browser) it calls onUnavailable so the caller
// can fall back to the phone's own camera picker.

import { useEffect, useRef, useState } from 'react'

export default function SelfieCamera({ onCapture, onClose, onUnavailable }) {
  const videoRef = useRef(null)
  const streamRef = useRef(null)
  const [facing, setFacing] = useState('user')
  const [ready, setReady] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let cancelled = false
    const start = async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        onUnavailable?.()
        return
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: facing, width: { ideal: 1440 }, height: { ideal: 1920 } },
          audio: false,
        })
        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop())
          return
        }
        streamRef.current = stream
        const video = videoRef.current
        if (video) {
          video.srcObject = stream
          await video.play().catch(() => {})
          setReady(true)
        }
      } catch (err) {
        console.error('CAMERA ERROR:', err)
        if (!cancelled) onUnavailable?.()
      }
    }
    start()
    return () => {
      cancelled = true
      setReady(false)
      streamRef.current?.getTracks().forEach((track) => track.stop())
      streamRef.current = null
    }
    // onUnavailable is a fresh function each render; restart only on flip.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [facing])

  const capture = () => {
    const video = videoRef.current
    if (!video || !video.videoWidth || busy) return
    setBusy(true)
    const canvas = document.createElement('canvas')
    canvas.width = video.videoWidth
    canvas.height = video.videoHeight
    // Drawn as the camera sees it (not mirrored), so text reads correctly.
    canvas.getContext('2d').drawImage(video, 0, 0)
    canvas.toBlob((blob) => {
      setBusy(false)
      if (!blob) return
      onCapture(new File([blob], `selfie-${Date.now()}.jpg`, { type: 'image/jpeg' }))
    }, 'image/jpeg', 0.92)
  }

  return (
    <div className="fixed inset-0 z-[60] flex flex-col bg-black">
      <div className="flex items-center justify-between px-5 pb-3 pt-[max(env(safe-area-inset-top),16px)]">
        <button type="button" onClick={onClose} className="rounded-full bg-white/10 px-4 py-2 text-[14px] font-semibold text-white">
          Cancel
        </button>
        <button
          type="button"
          aria-label="Switch camera"
          onClick={() => setFacing((f) => (f === 'user' ? 'environment' : 'user'))}
          className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
            <path d="M4 9a2 2 0 0 1 2-2h1.5l1-1.5h7l1 1.5H18a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V9Z" />
            <path d="M9.5 12.5a2.7 2.7 0 0 1 4.6-1.6M14.5 13.5a2.7 2.7 0 0 1-4.6 1.6M14.2 9.6v1.5h-1.5M9.8 16.4v-1.5h1.5" />
          </svg>
        </button>
      </div>

      <div className="relative flex-1 overflow-hidden">
        <video
          ref={videoRef}
          playsInline
          muted
          autoPlay
          className="absolute inset-0 h-full w-full object-cover"
          // Mirror only the front camera's preview, like a mirror.
          style={{ transform: facing === 'user' ? 'scaleX(-1)' : 'none' }}
        />
        {!ready && (
          <p className="absolute inset-0 flex items-center justify-center text-[14px] text-white/70">Starting camera…</p>
        )}
      </div>

      <div className="flex items-center justify-center pb-[max(env(safe-area-inset-bottom),24px)] pt-5">
        <button
          type="button"
          aria-label="Take photo"
          disabled={!ready || busy}
          onClick={capture}
          className="h-[74px] w-[74px] rounded-full border-4 border-white bg-white/25 transition active:scale-95 disabled:opacity-40"
        />
      </div>
    </div>
  )
}
