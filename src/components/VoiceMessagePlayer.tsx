'use client'

import React, { useState, useRef, useEffect } from 'react'

interface VoiceMessagePlayerProps {
  audioUrl: string
  durationLabel?: string | null
  isMe?: boolean
  isUrgent?: boolean
}

export default function VoiceMessagePlayer({
  audioUrl,
  durationLabel,
  isMe = false,
  isUrgent = false
}: VoiceMessagePlayerProps) {
  const [isPlaying, setIsPlaying] = useState(false)
  const [currentTime, setCurrentTime] = useState(0)
  const [totalDuration, setTotalDuration] = useState<number>(0)
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1)
  const [isLoading, setIsLoading] = useState(false)
  const [playableUrl, setPlayableUrl] = useState<string>(audioUrl)
  const audioRef = useRef<HTMLAudioElement | null>(null)

  // Format seconds to mm:ss
  const formatTime = (sec: number) => {
    if (!sec || isNaN(sec) || !isFinite(sec)) return '00:00'
    const m = Math.floor(sec / 60)
    const s = Math.floor(sec % 60)
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`
  }

  // Parse durationLabel (e.g. "00:07", "7s")
  useEffect(() => {
    if (durationLabel) {
      if (durationLabel.includes(':')) {
        const parts = durationLabel.split(':').map(Number)
        if (parts.length === 2 && !isNaN(parts[0]) && !isNaN(parts[1])) {
          setTotalDuration(parts[0] * 60 + parts[1])
        }
      } else if (durationLabel.endsWith('s')) {
        const s = parseInt(durationLabel, 10)
        if (!isNaN(s)) setTotalDuration(s)
      }
    }
  }, [durationLabel])

  // Convert Base64 Data URL to Blob Object URL for reliable browser playback and random access seeking
  useEffect(() => {
    if (!audioUrl) return

    let objectUrlToRevoke: string | null = null

    if (audioUrl.startsWith('data:audio/')) {
      try {
        const parts = audioUrl.split(';base64,')
        if (parts.length === 2) {
          const rawMime = parts[0].replace('data:', '').split(';')[0] || 'audio/webm'
          const base64Data = parts[1]
          const byteCharacters = atob(base64Data)
          const byteNumbers = new Array(byteCharacters.length)
          for (let i = 0; i < byteCharacters.length; i++) {
            byteNumbers[i] = byteCharacters.charCodeAt(i)
          }
          const byteArray = new Uint8Array(byteNumbers)
          const blob = new Blob([byteArray], { type: rawMime })
          const objUrl = URL.createObjectURL(blob)
          objectUrlToRevoke = objUrl
          setPlayableUrl(objUrl)
        } else {
          setPlayableUrl(audioUrl)
        }
      } catch (err) {
        console.warn('Base64 to blob conversion fallback:', err)
        const sanitized = audioUrl.replace(/data:audio\/[a-z0-9]+;codecs=[^;]+;base64,/i, (match) => {
          const mime = match.match(/data:(audio\/[a-z0-9]+)/i)?.[1] || 'audio/webm'
          return `data:${mime};base64,`
        })
        setPlayableUrl(sanitized)
      }
    } else {
      setPlayableUrl(audioUrl)
    }

    return () => {
      if (objectUrlToRevoke) {
        URL.revokeObjectURL(objectUrlToRevoke)
      }
    }
  }, [audioUrl])

  const togglePlay = (e?: React.MouseEvent) => {
    if (e) {
      e.stopPropagation()
      e.preventDefault()
    }
    if (!audioRef.current) return

    if (isPlaying) {
      audioRef.current.pause()
      setIsPlaying(false)
    } else {
      setIsLoading(true)
      audioRef.current.playbackRate = playbackSpeed || 1.0
      const playPromise = audioRef.current.play()
      if (playPromise !== undefined) {
        playPromise
          .then(() => {
            setIsPlaying(true)
            setIsLoading(false)
          })
          .catch(err => {
            console.error('Audio play error:', err)
            setIsPlaying(false)
            setIsLoading(false)
          })
      }
    }
  }

  const handleTimeUpdate = () => {
    if (audioRef.current) {
      setCurrentTime(audioRef.current.currentTime)
      if (audioRef.current.duration && !isNaN(audioRef.current.duration) && isFinite(audioRef.current.duration)) {
        setTotalDuration(audioRef.current.duration)
      }
    }
  }

  const handleLoadedMetadata = () => {
    if (audioRef.current && audioRef.current.duration && !isNaN(audioRef.current.duration) && isFinite(audioRef.current.duration)) {
      setTotalDuration(audioRef.current.duration)
    }
  }

  const handleEnded = () => {
    setIsPlaying(false)
    setCurrentTime(0)
    if (audioRef.current) {
      audioRef.current.currentTime = 0
    }
  }

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    e.stopPropagation()
    const newTime = parseFloat(e.target.value)
    setCurrentTime(newTime)
    if (audioRef.current) {
      audioRef.current.currentTime = newTime
    }
  }

  const cycleSpeed = (e: React.MouseEvent) => {
    e.stopPropagation()
    e.preventDefault()
    const speeds = [1, 1.5, 2]
    const nextIdx = (speeds.indexOf(playbackSpeed) + 1) % speeds.length
    const nextSpeed = speeds[nextIdx]
    setPlaybackSpeed(nextSpeed)
    if (audioRef.current) {
      audioRef.current.playbackRate = nextSpeed
    }
  }

  const progressPercent = totalDuration > 0 ? (currentTime / totalDuration) * 100 : 0

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className="w-full select-none pt-0.5 pb-1"
    >
      {/* Hidden native audio element */}
      <audio
        ref={audioRef}
        src={playableUrl}
        onTimeUpdate={handleTimeUpdate}
        onLoadedMetadata={handleLoadedMetadata}
        onEnded={handleEnded}
        onError={(err) => {
          console.warn('Audio playback error event:', err)
          setIsPlaying(false)
          setIsLoading(false)
        }}
        preload="auto"
      />

      <div className="flex items-center gap-2.5 sm:gap-3">
        {/* Play/Pause Button */}
        <button
          type="button"
          onClick={togglePlay}
          className={`w-9 h-9 sm:w-10 sm:h-10 rounded-full flex items-center justify-center transition-all cursor-pointer shadow-md shrink-0 active:scale-95 ${
            isUrgent
              ? 'bg-white text-rose-600 hover:bg-rose-50 shadow-rose-900/30 font-black'
              : isMe
              ? 'bg-white text-[#1E88E5] hover:bg-blue-50 shadow-blue-900/30 font-black'
              : 'bg-[#1E88E5] hover:bg-[#1976D2] text-white shadow-blue-500/20 font-black'
          }`}
          title={isPlaying ? 'Pause' : 'Play Voice Message'}
        >
          {isLoading ? (
            <span className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin"></span>
          ) : isPlaying ? (
            <span className="text-xs sm:text-sm font-black">⏸</span>
          ) : (
            <span className="text-xs sm:text-sm font-black ml-0.5">▶</span>
          )}
        </button>

        {/* Audio Waveform & Scrubber Section */}
        <div className="flex-1 min-w-0 space-y-1">
          {/* Animated Waveform Simulator Bars */}
          <div className="flex items-center gap-0.5 h-3.5 px-1 overflow-hidden">
            {[40, 75, 55, 90, 30, 85, 60, 100, 45, 70, 95, 35, 65, 80, 50, 90, 60, 75, 40, 85].map((val, idx) => {
              const active = progressPercent > (idx / 20) * 100
              return (
                <div
                  key={idx}
                  className={`w-1 rounded-full transition-all ${
                    active
                      ? (isUrgent || isMe) ? 'bg-white h-full' : 'bg-[#1E88E5] h-full'
                      : isUrgent ? 'bg-rose-300/80' : isMe ? 'bg-blue-300/80' : 'bg-slate-300'
                  } ${isPlaying && active ? 'animate-pulse' : ''}`}
                  style={{ height: isPlaying ? `${Math.max(25, (val * (0.6 + Math.random() * 0.4)))}%` : `${val}%` }}
                />
              )
            })}
          </div>

          {/* Interactive Scrubbing Slider */}
          <div className="relative flex items-center">
            <input
              type="range"
              min={0}
              max={totalDuration || 1}
              step={0.01}
              value={currentTime}
              onChange={handleSeek}
              onClick={(e) => e.stopPropagation()}
              className={`w-full h-1.5 rounded-lg appearance-none cursor-pointer focus:outline-none ${
                isUrgent ? 'accent-white bg-rose-400/80' : isMe ? 'accent-white bg-blue-300/80' : 'accent-[#1E88E5] bg-slate-200'
              }`}
            />
          </div>

          {/* Timer & Meta Row */}
          <div className={`flex items-center justify-between text-[10px] font-mono font-bold select-none pt-0.5 ${
            (isUrgent || isMe) ? 'text-white' : 'text-slate-600'
          }`}>
            <span>
              {formatTime(currentTime)} / {formatTime(totalDuration || 0)}
            </span>

            <div className="flex items-center gap-1.5">
              <span className={`text-[9px] uppercase tracking-wider font-extrabold flex items-center gap-0.5 ${
                isUrgent
                  ? 'text-white bg-white/20 px-1.5 py-0.2 rounded'
                  : isMe
                  ? 'text-white bg-white/20 px-1.5 py-0.2 rounded'
                  : 'text-slate-500'
              }`}>
                <span>{isUrgent ? '🚨' : '🎙️'}</span>
                <span>{isUrgent ? 'Emergency Voice' : 'Voice Note'}</span>
              </span>

              {/* Playback Speed Pill */}
              <button
                type="button"
                onClick={cycleSpeed}
                className={`px-1.5 py-0.5 rounded text-[9px] font-black cursor-pointer transition-all ${
                  isUrgent
                    ? 'bg-white/20 hover:bg-white/30 text-white'
                    : isMe
                    ? 'bg-white/20 hover:bg-white/30 text-white'
                    : 'bg-slate-200/80 hover:bg-slate-300 text-slate-700'
                }`}
                title="Change Playback Speed"
              >
                {playbackSpeed}x
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
