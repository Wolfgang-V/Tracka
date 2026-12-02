// Skin diary: photos and notes kept apart, each grouped by date.
//
// Photos: as many a day as you like (camera or several from the library at
// once), shown day by day; tap one to open it, tick two to compare.
// Notes: one note per day (skin_logs.note), written and edited on their own.
//
// The camera is SelfieCamera (mirror preview, right-way-round photo); if it
// can't start, the phone's own camera picker is used instead.

import { useEffect, useMemo, useRef, useState } from 'react'
import SelfieCamera from '../share/SelfieCamera'
import { localDateString } from '../lib/core/planNight'

const longDate = (d) => new Date(`${d}T00:00:00`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })
const shortDate = (d) => new Date(`${d}T00:00:00`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })

export default function SkinDiaryScreen({
  t,
  progressPhotos,
  photoUrls,
  skinLogs,
  photoUploading,
  photoError,
  setPhotoError,
  uploadProgressPhoto,
  deleteProgressPhoto,
  saveNoteForDate,
  confirmAction,
  onBack,
}) {
  const [tab, setTab] = useState('photos')
  const [cameraOpen, setCameraOpen] = useState(false)
  const [pending, setPending] = useState([]) // [{ file, url }]
  const [pendingDate, setPendingDate] = useState(localDateString())
  const [viewingId, setViewingId] = useState(null)
  const [compareIds, setCompareIds] = useState([])
  const [noteEditor, setNoteEditor] = useState(null) // { date, text, existing }
  const [busy, setBusy] = useState(null)
  // The in-app camera couldn't start: "Take selfie" opens the phone's own.
  const [cameraUnavailable, setCameraUnavailable] = useState(false)
  const touchStartRef = useRef(null)

  // Free preview links when leaving the screen.
  const pendingRef = useRef(pending)
  useEffect(() => { pendingRef.current = pending }, [pending])
  useEffect(() => () => pendingRef.current.forEach((p) => URL.revokeObjectURL(p.url)), [])

  const addFiles = (files) => {
    const list = [...(files || [])].filter((f) => f.type.startsWith('image/') || !f.type)
    if (!list.length) return
    setPhotoError(null)
    if (!pending.length) setPendingDate(localDateString())
    setPending((cur) => [...cur, ...list.map((file) => ({ file, url: URL.createObjectURL(file) }))])
  }

  const removePending = (i) => setPending((cur) => {
    URL.revokeObjectURL(cur[i].url)
    return cur.filter((_, j) => j !== i)
  })

  const clearPending = () => {
    pending.forEach((p) => URL.revokeObjectURL(p.url))
    setPending([])
  }

  const savePending = async () => {
    setBusy('upload')
    let left = [...pending]
    for (const p of pending) {
      const ok = await uploadProgressPhoto(p.file, pendingDate)
      if (!ok) break
      URL.revokeObjectURL(p.url)
      left = left.filter((x) => x !== p)
    }
    setPending(left)
    setBusy(null)
  }

  // Photos, newest day first; within a day, in the order they were added.
  const photos = useMemo(() => [...progressPhotos].sort((a, b) =>
    b.local_date.localeCompare(a.local_date) || (a.created_at || '').localeCompare(b.created_at || '')
  ), [progressPhotos])
  const photoDays = useMemo(() => {
    const days = new Map()
    for (const p of photos) {
      if (!days.has(p.local_date)) days.set(p.local_date, [])
      days.get(p.local_date).push(p)
    }
    return [...days.entries()]
  }, [photos])

  const notes = useMemo(() => skinLogs
    .filter((l) => l.note?.trim())
    .sort((a, b) => b.local_date.localeCompare(a.local_date)), [skinLogs])

  const viewingIndex = photos.findIndex((p) => p.id === viewingId)
  const viewing = viewingIndex >= 0 ? photos[viewingIndex] : null
  const move = (offset) => {
    const next = photos[viewingIndex + offset]
    if (next) setViewingId(next.id)
  }

  const toggleCompare = (id) => setCompareIds((ids) => {
    if (ids.includes(id)) return ids.filter((x) => x !== id)
    if (ids.length >= 2) return [ids[1], id]
    return [...ids, id]
  })
  const comparing = compareIds
    .map((id) => photos.find((p) => p.id === id))
    .filter(Boolean)
    .sort((a, b) => a.local_date.localeCompare(b.local_date))

  const openNote = (date) => {
    const existing = skinLogs.find((l) => l.local_date === date)?.note || ''
    setNoteEditor({ date, text: existing, existing: !!existing.trim() })
  }

  const saveNote = async () => {
    setBusy('note')
    const ok = await saveNoteForDate(noteEditor.date, noteEditor.text.trim())
    setBusy(null)
    if (ok) setNoteEditor(null)
  }

  const deleteNote = async () => {
    if (confirmAction && !(await confirmAction('Delete this note?'))) return
    setBusy('note')
    const ok = await saveNoteForDate(noteEditor.date, '')
    setBusy(null)
    if (ok) setNoteEditor(null)
  }

  const deletePhoto = async (photo) => {
    if (confirmAction && !(await confirmAction('Delete this photo?'))) return
    setBusy('delete')
    const nextId = photos[viewingIndex + 1]?.id || photos[viewingIndex - 1]?.id || null
    const ok = await deleteProgressPhoto(photo)
    setBusy(null)
    if (ok) {
      setCompareIds((ids) => ids.filter((id) => id !== photo.id))
      setViewingId(nextId)
    }
  }

  const tabButton = (key, label, count) => (
    <button
      type="button"
      onClick={() => setTab(key)}
      className={`flex-1 rounded-xl py-2.5 text-[14px] font-semibold transition ${tab === key ? t.btn : t.muted}`}
    >
      {label}{count ? ` · ${count}` : ''}
    </button>
  )

  return (
    <main className={`min-h-screen ${t.page} transition-colors duration-500`}>
      <div className="mx-auto flex min-h-screen w-full max-w-md flex-col px-6 pb-6 pt-7">

        <button onClick={onBack} className={`-ml-2 flex items-center gap-1 py-2 text-[15px] ${t.muted}`}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M15 5l-7 7 7 7" />
          </svg>
          Today
        </button>

        <div className="mt-5">
          <h1 className="font-display text-[36px] font-light leading-[1.05] tracking-tight">Skin diary</h1>
          <p className={`mt-3 text-[15px] leading-relaxed ${t.muted}`}>
            Document your skin journey and see your progress over time.
          </p>
        </div>

        <div className={`mt-6 flex gap-1 rounded-2xl border p-1 ${t.hair}`}>
          {tabButton('photos', 'Photos', progressPhotos.length)}
          {tabButton('notes', 'Notes', notes.length)}
        </div>

        {tab === 'photos' && (
          <>
            <div className="mt-4 grid grid-cols-2 gap-3">
              {cameraUnavailable ? (
                <label className={`flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border py-7 text-[13px] font-semibold ${t.hair} ${t.muted}`}>
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M4 8a2 2 0 0 1 2-2h1.2l.8-1.6A1 1 0 0 1 8.9 4h6.2a1 1 0 0 1 .9.6L16.8 6H18a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8Z" />
                  <circle cx="12" cy="13" r="3.5" />
                </svg>
                  Take selfie
                  <input
                    type="file"
                    accept="image/*"
                    capture="user"
                    className="hidden"
                    onChange={(e) => { addFiles(e.target.files); e.target.value = '' }}
                  />
                </label>
              ) : (
                <button
                  type="button"
                  onClick={() => setCameraOpen(true)}
                  className={`flex flex-col items-center justify-center gap-2 rounded-2xl border py-7 text-[13px] font-semibold ${t.hair} ${t.muted}`}
                >
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M4 8a2 2 0 0 1 2-2h1.2l.8-1.6A1 1 0 0 1 8.9 4h6.2a1 1 0 0 1 .9.6L16.8 6H18a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8Z" />
                  <circle cx="12" cy="13" r="3.5" />
                </svg>
                  Take selfie
                </button>
              )}
              <label className={`flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border py-7 text-[13px] font-semibold ${t.hair} ${t.muted}`}>
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="3" y="4" width="18" height="16" rx="2" />
                  <path d="M3 16l4.5-4.5a2 2 0 0 1 2.8 0L15 16M14 15l1.5-1.5a2 2 0 0 1 2.8 0L21 16" />
                  <circle cx="8" cy="9" r="1.4" />
                </svg>
                Upload from library
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={(e) => { addFiles(e.target.files); e.target.value = '' }}
                />
              </label>
            </div>

            {cameraUnavailable && !pending.length && (
              <p className={`mt-3 text-[13px] leading-relaxed ${t.muted}`}>
                Tracka+ couldn't open the camera (camera access may be off). Tap Take selfie again to use your phone's camera instead.
              </p>
            )}

            {pending.length > 0 && (
              <div className={`mt-5 rounded-3xl ${t.surface} p-4`}>
                <div className="grid grid-cols-3 gap-2">
                  {pending.map((p, i) => (
                    <div key={p.url} className="relative">
                      <img src={p.url} alt="" className="aspect-square w-full rounded-xl object-cover" />
                      <button
                        type="button"
                        aria-label="Remove this photo"
                        onClick={() => removePending(i)}
                        className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-black/55 text-[13px] text-white"
                      >
                        ✕
                      </button>
                    </div>
                  ))}
                  <label className={`flex aspect-square w-full cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed text-[12px] font-semibold ${t.hair} ${t.muted}`}>
                    <span className="text-[22px] leading-none">+</span>
                    Add more
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      className="hidden"
                      onChange={(e) => { addFiles(e.target.files); e.target.value = '' }}
                    />
                  </label>
                </div>

                <label className="mt-4 block text-[13px] font-semibold">Date taken</label>
                <input
                  type="date"
                  value={pendingDate}
                  max={localDateString()}
                  onChange={(e) => setPendingDate(e.target.value || localDateString())}
                  className={`mt-1.5 w-full rounded-xl border px-3 py-2.5 text-[14px] ${t.hair}`}
                />

                <div className="mt-4 flex gap-2">
                  <button
                    type="button"
                    onClick={clearPending}
                    disabled={busy === 'upload'}
                    className={`flex-1 rounded-2xl border py-3 text-[14px] font-semibold ${t.hair} ${t.muted} disabled:opacity-50`}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={busy === 'upload' || photoUploading}
                    onClick={savePending}
                    className={`flex-1 rounded-2xl py-3 text-[14px] font-bold ${t.btn} disabled:opacity-60`}
                  >
                    {busy === 'upload' ? 'Saving…' : pending.length === 1 ? 'Save photo' : `Save ${pending.length} photos`}
                  </button>
                </div>
              </div>
            )}

            {photoError && <p className={`mt-3 text-[13px] ${t.danger}`}>{photoError}</p>}

            {comparing.length === 2 && (
              <div className={`mt-5 rounded-3xl ${t.surface} p-4`}>
                <div className="flex items-center justify-between">
                  <h2 className="text-[15px] font-semibold">Compare</h2>
                  <button type="button" onClick={() => setCompareIds([])} className={`text-[13px] ${t.muted}`}>Clear</button>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  {comparing.map((photo) => (
                    <div key={photo.id}>
                      {photoUrls[photo.path] && (
                        <img src={photoUrls[photo.path]} alt="" className="aspect-square w-full rounded-xl object-cover" />
                      )}
                      <p className={`mt-1.5 text-center text-[12px] ${t.faint}`}>
                        {new Date(`${photo.local_date}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="mt-6">
              <div className="flex items-center justify-between">
                <h2 className="text-[15px] font-semibold">Your photos</h2>
                {photos.length > 1 && <p className={`text-[12px] ${t.faint}`}>Tick two to compare</p>}
              </div>

              {photoDays.length === 0 ? (
                <p className={`mt-3 text-[13px] leading-relaxed ${t.muted}`}>
                  No photos yet. Take a selfie or upload one to start your skin diary.
                </p>
              ) : (
                photoDays.map(([date, dayPhotos]) => (
                  <div key={date} className="mt-4">
                    <p className={`text-[12px] font-semibold ${t.faint}`}>
                      {shortDate(date)}{dayPhotos.length > 1 ? ` · ${dayPhotos.length} photos` : ''}
                    </p>
                    <div className="mt-2 grid grid-cols-3 gap-2">
                      {dayPhotos.map((photo) => (
                        <button
                          key={photo.id}
                          type="button"
                          onClick={() => { setPhotoError(null); setViewingId(photo.id) }}
                          className={`relative aspect-square w-full overflow-hidden rounded-xl ${t.chip}`}
                        >
                          {photoUrls[photo.path] && (
                            <img src={photoUrls[photo.path]} alt="" className="h-full w-full object-cover" />
                          )}
                          <span
                            role="button"
                            aria-label="Compare this photo"
                            onClick={(e) => { e.stopPropagation(); toggleCompare(photo.id) }}
                            className={`absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-full border border-white/70 text-[11px] font-bold ${
                              compareIds.includes(photo.id) ? t.nodeDone : 'bg-black/30 text-white'
                            }`}
                          >
                            {compareIds.includes(photo.id) ? compareIds.indexOf(photo.id) + 1 : ''}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                ))
              )}
            </div>
          </>
        )}

        {tab === 'notes' && (
          <>
            {noteEditor ? (
              <div className={`mt-4 rounded-3xl ${t.surface} p-4`}>
                <label className="block text-[13px] font-semibold">Date</label>
                <input
                  type="date"
                  value={noteEditor.date}
                  max={localDateString()}
                  disabled={noteEditor.existing}
                  onChange={(e) => openNote(e.target.value || localDateString())}
                  className={`mt-1.5 w-full rounded-xl border px-3 py-2.5 text-[14px] ${t.hair} disabled:opacity-70`}
                />
                <label className="mt-4 block text-[13px] font-semibold">Note</label>
                <textarea
                  autoFocus
                  value={noteEditor.text}
                  onChange={(e) => setNoteEditor((n) => ({ ...n, text: e.target.value }))}
                  placeholder="How is your skin today? Anything new in your routine?"
                  rows={5}
                  className={`mt-1.5 w-full rounded-xl border ${t.hair} p-3 text-[14px] outline-none`}
                />
                <div className="mt-3 flex gap-2">
                  <button
                    type="button"
                    onClick={() => setNoteEditor(null)}
                    className={`flex-1 rounded-2xl border py-3 text-[14px] font-semibold ${t.hair} ${t.muted}`}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={busy === 'note' || !noteEditor.text.trim()}
                    onClick={saveNote}
                    className={`flex-1 rounded-2xl py-3 text-[14px] font-bold ${t.btn} disabled:opacity-50`}
                  >
                    {busy === 'note' ? 'Saving…' : 'Save note'}
                  </button>
                </div>
                {noteEditor.existing && (
                  <button
                    type="button"
                    disabled={busy === 'note'}
                    onClick={deleteNote}
                    className="mt-4 w-full text-center text-[14px] font-semibold text-rose-500 disabled:opacity-50"
                  >
                    Delete note
                  </button>
                )}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => openNote(localDateString())}
                className={`mt-4 flex w-full items-center justify-center gap-2 rounded-2xl py-4 text-[15px] font-bold ${t.btn}`}
              >
                <span className="text-[20px] leading-none">+</span> Add a note
              </button>
            )}

            <div className="mt-6">
              <h2 className="text-[15px] font-semibold">Your notes</h2>
              {notes.length === 0 ? (
                <p className={`mt-3 text-[13px] leading-relaxed ${t.muted}`}>
                  No notes yet. Jot down how your skin feels, breakouts, or new products, one note a day.
                </p>
              ) : (
                <div className="mt-3 flex flex-col gap-2.5">
                  {notes.map((n) => (
                    <button
                      key={n.local_date}
                      type="button"
                      onClick={() => { openNote(n.local_date); window.scrollTo({ top: 0, behavior: 'smooth' }) }}
                      className={`w-full rounded-2xl border ${t.hair} p-4 text-left`}
                    >
                      <p className={`text-[12px] font-semibold ${t.faint}`}>{shortDate(n.local_date)}</p>
                      <p className="mt-1 line-clamp-4 whitespace-pre-line text-[14px] leading-relaxed">{n.note}</p>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </>
        )}

        {viewing && (
          <div
            className="fixed inset-0 z-20 flex flex-col overflow-y-auto bg-black/90 px-6 py-8"
            onTouchStart={(e) => {
              const touch = e.touches[0]
              touchStartRef.current = { x: touch.clientX, y: touch.clientY }
            }}
            onTouchEnd={(e) => {
              const start = touchStartRef.current
              const touch = e.changedTouches[0]
              touchStartRef.current = null
              if (!start || Math.abs(touch.clientX - start.x) < 60 || Math.abs(touch.clientY - start.y) > Math.abs(touch.clientX - start.x)) return
              move(touch.clientX < start.x ? 1 : -1)
            }}
          >
            <button
              type="button"
              onClick={() => setViewingId(null)}
              className="self-end rounded-full bg-white/10 px-4 py-2 text-[14px] font-semibold text-white"
            >
              Close
            </button>

            <div className="relative mt-4 flex min-h-[55vh] items-center justify-center">
              {photoUrls[viewing.path] && (
                <img src={photoUrls[viewing.path]} alt="Skin diary photo" className="max-h-[65vh] w-full object-contain" />
              )}
              <button
                type="button"
                aria-label="Newer photo"
                disabled={viewingIndex <= 0}
                onClick={() => move(-1)}
                className="absolute left-0 flex h-10 w-10 items-center justify-center rounded-full bg-black/45 text-white disabled:opacity-30"
              >
                ‹
              </button>
              <button
                type="button"
                aria-label="Older photo"
                disabled={viewingIndex >= photos.length - 1}
                onClick={() => move(1)}
                className="absolute right-0 flex h-10 w-10 items-center justify-center rounded-full bg-black/45 text-white disabled:opacity-30"
              >
                ›
              </button>
            </div>

            <p className="mt-4 text-center text-[14px] text-white/80">{longDate(viewing.local_date)}</p>
            {/* Older photos were saved with a note attached; still shown. */}
            {viewing.note?.trim() && (
              <p className="mt-2 whitespace-pre-line text-center text-[14px] leading-relaxed text-white/70">{viewing.note}</p>
            )}

            <button
              type="button"
              disabled={busy === 'delete'}
              onClick={() => deletePhoto(viewing)}
              className="mt-auto pt-6 text-[14px] font-semibold text-rose-400 disabled:opacity-50"
            >
              {busy === 'delete' ? 'Deleting…' : 'Delete photo'}
            </button>

            {photoError && <p className="mt-3 text-center text-[13px] text-rose-400">{photoError}</p>}
          </div>
        )}

        {cameraOpen && (
          <SelfieCamera
            onClose={() => setCameraOpen(false)}
            onCapture={(file) => { setCameraOpen(false); addFiles([file]) }}
            onUnavailable={() => { setCameraOpen(false); setCameraUnavailable(true) }}
          />
        )}
      </div>
    </main>
  )
}
